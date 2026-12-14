import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from "electron";
import { join } from "node:path";
import { ouvrirCoeur, type Coeur } from "../coeur";
import { coffreDuSysteme } from "./coffre";
import { brancherImpression } from "./impression";
import { operations, type Operation, type Reponse } from "./pont";

const racine = join(import.meta.dirname, "..", "..");

// Les données restent dans le dossier d'origine (%APPDATA%\Appli Patients), quel que soit le nom
// affiché de l'application : le renommage en OstéoSuivi ne doit pas les faire disparaître.
app.setPath("userData", join(app.getPath("appData"), "Appli Patients"));

function creerFenetre(): void {
  const fenetre = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "OstéoSuivi",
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

  const ouvrir = () =>
    ouvrirCoeur({
      // En développement, un dossier à part : jamais les données de l'application installée.
      dossierDonnees: join(app.getPath("userData"), app.isPackaged ? "donnees" : "donnees-dev"),
      horloge: () => new Date(),
      coffre: coffreDuSysteme,
    });

  let coeur: Coeur;
  try {
    coeur = ouvrir();
  } catch (erreur) {
    dialog.showErrorBox(
      "Impossible d'ouvrir les données",
      erreur instanceof Error ? erreur.message : String(erreur),
    );
    app.quit();
    return;
  }

  ipcMain.handle("coeur", (evenement, operation: Operation, args: unknown[]): Reponse => {
    try {
      if (!operations.includes(operation)) throw new Error("Opération inconnue.");
      const executer = coeur[operation] as (...args: unknown[]) => unknown;
      return { ok: true, valeur: executer(...args) };
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      // Échec en plein remplacement : la page va se recharger, le dire dans une boîte.
      if (coeur.estFerme()) dialog.showErrorBox("La restauration a échoué", message);
      return { ok: false, message };
    } finally {
      // La restauration ferme le cœur, qu'elle aboutisse ou non : le rouvrir, et
      // repartir d'un écran neuf. (La page ne peut pas se recharger elle-même.)
      if (coeur.estFerme()) {
        coeur = ouvrir();
        setImmediate(() => evenement.sender.reload());
      }
    }
  });
  ipcMain.handle("choisir-dossier", async (evenement) => {
    const fenetre = BrowserWindow.fromWebContents(evenement.sender)!;
    const choix = await dialog.showOpenDialog(fenetre, {
      title: "Dossier de sauvegarde",
      properties: ["openDirectory", "createDirectory"],
    });
    return choix.filePaths[0] ?? "";
  });
  ipcMain.handle("choisir-sauvegarde", async (evenement) => {
    const fenetre = BrowserWindow.fromWebContents(evenement.sender)!;
    const choix = await dialog.showOpenDialog(fenetre, {
      title: "Sauvegarde à restaurer",
      properties: ["openFile"],
      filters: [{ name: "Sauvegardes", extensions: ["sauvegarde"] }],
    });
    return choix.filePaths[0] ?? "";
  });
  ipcMain.handle("choisir-document", async (evenement) => {
    const fenetre = BrowserWindow.fromWebContents(evenement.sender)!;
    const choix = await dialog.showOpenDialog(fenetre, {
      title: "Document à joindre",
      properties: ["openFile"],
      filters: [{ name: "PDF et images", extensions: ["pdf", "png", "jpg", "jpeg", "gif", "webp"] }],
    });
    return choix.filePaths[0] ?? "";
  });
  ipcMain.handle("ouvrir-document", async (_evenement, id: number): Promise<Reponse> => {
    try {
      // Le cœur vérifie le code et prépare la copie ; l'interface n'a jamais de chemin à fournir.
      const erreur = await shell.openPath(coeur.extraireDocument(id));
      if (erreur) throw new Error("Le document n'a pas pu être ouvert. Un lecteur de PDF ou d'images est-il installé ?");
      return { ok: true, valeur: undefined };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : String(e) };
    }
  });
  ipcMain.handle("choisir-excel", async (evenement, nom: string) => {
    const fenetre = BrowserWindow.fromWebContents(evenement.sender)!;
    const choix = await dialog.showSaveDialog(fenetre, {
      title: "Exporter en Excel",
      // Le nom proposé ne doit désigner qu'un fichier, jamais un chemin.
      defaultPath: `${nom.replace(/[^\p{L}\p{N} ._-]/gu, "")}.xlsx`,
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });
    return choix.canceled ? "" : (choix.filePath ?? "");
  });
  app.on("will-quit", () => {
    // Un échec est signalé, puis la fermeture continue.
    const echec = coeur.sauvegarderALaFermeture();
    if (echec) dialog.showErrorBox("La sauvegarde a échoué", echec);
    coeur.fermer();
  });

  brancherImpression();

  Menu.setApplicationMenu(null);
  creerFenetre();
}

// Champs de date au format français, quelle que soit la langue de Windows.
app.commandLine.appendSwitch("lang", "fr-FR");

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
