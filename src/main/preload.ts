import { contextBridge, ipcRenderer } from "electron";
import { operations, type PontSysteme, type Reponse } from "./pont";

const pont = Object.fromEntries(
  operations.map((operation) => [
    operation,
    async (...args: unknown[]) => {
      const reponse: Reponse = await ipcRenderer.invoke("coeur", operation, args);
      if (!reponse.ok) throw new Error(reponse.message);
      return reponse.valeur;
    },
  ]),
);

contextBridge.exposeInMainWorld("coeur", pont);

const systeme: PontSysteme = {
  choisirDossier: () => ipcRenderer.invoke("choisir-dossier"),
  choisirSauvegarde: () => ipcRenderer.invoke("choisir-sauvegarde"),
  enregistrerPdf: (nomPropose) => ipcRenderer.invoke("enregistrer-pdf", nomPropose),
  imprimer: () => ipcRenderer.invoke("imprimer"),
};

contextBridge.exposeInMainWorld("systeme", systeme);
