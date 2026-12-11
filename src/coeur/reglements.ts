import type { DatabaseSync } from "node:sqlite";
import { estUneDate, jour } from "./dates";
import type { Encaissements, Facture, ModeReglement, Reglement } from "./types";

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
      if (facture.annule) throw new Error("Un avoir ne se règle pas.");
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

    /**
     * Entre deux jours compris : les règlements reçus, moins les avoirs émis sur
     * des factures qui avaient été réglées (comptés à la date de l'avoir).
     */
    encaissements(du: string, au: string): Encaissements {
      if (!estUneDate(du) || !estUneDate(au) || du > au) throw new Error("La période n'est pas valide.");
      const lignes = base
        .prepare(
          `SELECT r.mode, f.montant_centimes AS montant FROM reglement r
             JOIN facture f ON f.id = r.facture_id
             WHERE r.date BETWEEN ? AND ?
           UNION ALL
           SELECT r.mode, avoir.montant_centimes AS montant FROM facture avoir
             JOIN reglement r ON r.facture_id = avoir.annule_id
             WHERE avoir.date_emission BETWEEN ? AND ?`,
        )
        .all(du, au, du, au);
      const parMode: Record<ModeReglement, number> = { especes: 0, cheque: 0, carte: 0, virement: 0 };
      for (const ligne of lignes) parMode[ligne.mode as ModeReglement] += Number(ligne.montant);
      return { totalCentimes: Object.values(parMode).reduce((a, b) => a + b, 0), parMode };
    },
  };
}
