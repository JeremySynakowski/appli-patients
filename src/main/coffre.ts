import { safeStorage } from "electron";
import type { Coffre } from "../coeur";

/** Sous Windows, `safeStorage` lie le secret à la session de l'utilisateur (DPAPI). */
export const coffreDuSysteme: Coffre = {
  proteger(secret) {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error("La protection du système n'est pas disponible sur ce poste.");
    }
    return safeStorage.encryptString(secret.toString("base64")).toString("base64");
  },
  reveler(protege) {
    return Buffer.from(safeStorage.decryptString(Buffer.from(protege, "base64")), "base64");
  },
};
