import type { DatabaseSync } from "node:sqlite";
import { estUneDate, jour } from "./dates";
import type { Facture, ModeReglement, Reglement } from "./types";

const modes: readonly ModeReglement[] = ["especes", "cheque", "carte", "virement"];

interface Dependances {
  lireFacture(id: number): Facture;
  listerFactures(): Facture[];
}

export function gestionReglements(base: DatabaseSync, horloge: () => Date, factures: Dependances) {
  return {
    /** Note que la facture a été payée en totalité. */
    enregistrerReglement(factureId: number, { date, mode }: Reglement): void {
      const facture = factures.lireFacture(factureId);
      if (facture.annule) throw new Error("Une annulation ne se règle pas.");
      if (facture.annuleePar) throw new Error("Cette facture a été annulée.");
      if (facture.reglement) throw new Error("Cette facture est déjà réglée.");
      if (!estUneDate(date)) throw new Error("La date du règlement n'est pas valide.");
      if (date > jour(horloge())) throw new Error("La date du règlement est dans le futur.");
      if (!modes.includes(mode)) throw new Error("Choisissez un mode de règlement.");
      base.prepare("INSERT INTO reglement (facture_id, date, mode) VALUES (?, ?, ?)").run(factureId, date, mode);
    },

    facturesEnAttente(): Facture[] {
      return factures.listerFactures().filter((f) => !f.annule && !f.annuleePar && !f.reglement);
    },
  };
}
