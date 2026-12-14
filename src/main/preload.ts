import { contextBridge, ipcRenderer } from "electron";
import { operations, type PontSysteme, type Reponse } from "./pont";

/** Appelle le processus principal et rend sa valeur, ou lève son message d'erreur. */
async function appeler(canal: string, ...args: unknown[]): Promise<any> {
  const reponse: Reponse = await ipcRenderer.invoke(canal, ...args);
  if (!reponse.ok) throw new Error(reponse.message);
  return reponse.valeur;
}

const pont = Object.fromEntries(
  operations.map((operation) => [
    operation,
    (...args: unknown[]) => appeler("coeur", operation, args),
  ]),
);

contextBridge.exposeInMainWorld("coeur", pont);

const systeme: PontSysteme = {
  choisirDossier: () => ipcRenderer.invoke("choisir-dossier"),
  choisirSauvegarde: () => ipcRenderer.invoke("choisir-sauvegarde"),
  choisirDocument: () => ipcRenderer.invoke("choisir-document"),
  ouvrirDocument: (id) => appeler("ouvrir-document", id),
  enregistrerPdf: (nomPropose) => appeler("enregistrer-pdf", nomPropose),
  choisirExcel: (nomPropose) => ipcRenderer.invoke("choisir-excel", nomPropose),
  imprimer: () => appeler("imprimer"),
};

contextBridge.exposeInMainWorld("systeme", systeme);
