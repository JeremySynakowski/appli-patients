import type { DatabaseSync } from "node:sqlite";
import { estUneDate, jour } from "./dates";
import type { ModeReglement, Reglement } from "./types";

const modes: readonly ModeReglement[] = ["especes", "cheque", "carte", "virement"];

/** Les règles d'un règlement, quelle que soit la facture. */
export function verifierReglement({ date, mode }: Reglement, horloge: () => Date): void {
  if (!estUneDate(date)) throw new Error("La date du règlement n'est pas valide.");
  if (date > jour(horloge())) throw new Error("La date du règlement est dans le futur.");
  if (!modes.includes(mode)) throw new Error("Choisissez un mode de règlement.");
}

export function ecrireReglement(base: DatabaseSync, factureId: number, { date, mode }: Reglement): void {
  base.prepare("INSERT INTO reglement (facture_id, date, mode) VALUES (?, ?, ?)").run(factureId, date, mode);
}
