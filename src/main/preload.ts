import { contextBridge, ipcRenderer } from "electron";
import type { PontCoeur } from "./pont";

const pont: PontCoeur = {
  accueil: () => ipcRenderer.invoke("coeur:accueil"),
};

contextBridge.exposeInMainWorld("coeur", pont);
