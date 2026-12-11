import { BrowserWindow, dialog, ipcMain, type WebContents } from "electron";
import { writeFile } from "node:fs/promises";
import type { Reponse } from "./pont";

async function enregistrerPdf(page: WebContents, nom: string): Promise<string> {
  const choix = await dialog.showSaveDialog(BrowserWindow.fromWebContents(page)!, {
    title: "Enregistrer en PDF",
    // Le nom proposé ne doit désigner qu'un fichier, jamais un chemin.
    defaultPath: `${nom.replace(/[^\p{L}\p{N} ._-]/gu, "")}.pdf`,
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (choix.canceled || !choix.filePath) return "";
  const pdf = await page.printToPDF({ pageSize: "A4" });
  try {
    await writeFile(choix.filePath, pdf);
  } catch {
    throw new Error("Le fichier n'a pas pu être écrit. Est-il ouvert dans un autre programme ?");
  }
  return choix.filePath;
}

/** Ouvre la boîte d'impression de Windows ; l'annuler n'est pas une erreur. */
function imprimer(page: WebContents): Promise<void> {
  return new Promise((reussi, echoue) => {
    page.print({}, (succes, raison) => {
      if (succes || /cancel/i.test(raison)) reussi();
      else echoue(new Error("L'impression a échoué. Vérifiez qu'une imprimante est installée et allumée."));
    });
  });
}

/** Répond comme le cœur métier : le message d'erreur arrive tel quel à l'interface. */
async function repondre(action: () => Promise<unknown>): Promise<Reponse> {
  try {
    return { ok: true, valeur: await action() };
  } catch (erreur) {
    return { ok: false, message: erreur instanceof Error ? erreur.message : String(erreur) };
  }
}

/** PDF et impression de la page affichée ; la feuille de style d'impression n'en garde que la facture. */
export function brancherImpression(): void {
  ipcMain.handle("enregistrer-pdf", (evenement, nom: string) =>
    repondre(() => enregistrerPdf(evenement.sender, nom)),
  );
  ipcMain.handle("imprimer", (evenement) => repondre(() => imprimer(evenement.sender)));
}
