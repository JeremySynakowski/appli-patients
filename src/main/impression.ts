import { BrowserWindow, dialog, ipcMain } from "electron";
import { writeFile } from "node:fs/promises";

/** PDF et impression de la page affichée ; la feuille de style d'impression n'en garde que la facture. */
export function brancherImpression(): void {
  ipcMain.handle("enregistrer-pdf", async (evenement, nom: string) => {
    const fenetre = BrowserWindow.fromWebContents(evenement.sender)!;
    const choix = await dialog.showSaveDialog(fenetre, {
      title: "Enregistrer en PDF",
      // Le nom proposé ne doit désigner qu'un fichier, jamais un chemin.
      defaultPath: `${nom.replace(/[^\p{L}\p{N} ._-]/gu, "")}.pdf`,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (choix.canceled || !choix.filePath) return "";
    const pdf = await evenement.sender.printToPDF({ pageSize: "A4" });
    try {
      await writeFile(choix.filePath, pdf);
    } catch {
      throw new Error("Le fichier n'a pas pu être écrit. Est-il ouvert dans un autre programme ?");
    }
    return choix.filePath;
  });

  ipcMain.handle("imprimer", (evenement) => {
    // La boîte d'impression de Windows s'ouvre ; l'annuler n'est pas une erreur.
    evenement.sender.print({});
  });
}
