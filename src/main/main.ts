import { app, BrowserWindow, dialog, ipcMain, Menu, session } from "electron";
import { join } from "node:path";
import { ouvrirCoeur, type Coeur } from "../coeur";

const racine = join(import.meta.dirname, "..", "..");

function creerFenetre(): void {
  const fenetre = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "Appli Patients",
    icon: join(racine, "assets", "icone.png"),
    backgroundColor: "#FFFAF5",
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  fenetre.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  fenetre.webContents.on("will-navigate", (evenement) => evenement.preventDefault());
  void fenetre.loadFile(join(racine, "dist", "interface", "index.html"));
}

function demarrer(): void {
  // L'application est entièrement locale : toute requête réseau est annulée.
  session.defaultSession.webRequest.onBeforeRequest((requete, repondre) => {
    repondre({ cancel: !/^(file|data|devtools):/.test(requete.url) });
  });

  let coeur: Coeur;
  try {
    coeur = ouvrirCoeur({
      // En développement, un dossier à part : jamais les données de l'application installée.
      dossierDonnees: join(app.getPath("userData"), app.isPackaged ? "donnees" : "donnees-dev"),
      horloge: () => new Date(),
    });
  } catch (erreur) {
    dialog.showErrorBox(
      "Impossible d'ouvrir les données",
      erreur instanceof Error ? erreur.message : String(erreur),
    );
    app.quit();
    return;
  }

  ipcMain.handle("coeur:accueil", () => coeur.accueil());
  app.on("will-quit", () => coeur.fermer());

  Menu.setApplicationMenu(null);
  creerFenetre();
}

// Une seule instance à la fois, pour qu'une seule écrive dans la base.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [fenetre] = BrowserWindow.getAllWindows();
    if (fenetre?.isMinimized()) fenetre.restore();
    fenetre?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(demarrer);
}
