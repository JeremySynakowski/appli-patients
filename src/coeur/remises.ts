import type { DatabaseSync } from "node:sqlite";
import { estUneDate, jour } from "./dates";
import type { LigneRemise, Remise } from "./types";

const colonnes = `r.facture_id AS factureId, f.numero, f.patient, r.date, r.mode,
  f.montant_centimes AS montantCentimes
  FROM reglement r JOIN facture f ON f.id = r.facture_id`;

function remiseDe(id: number, date: string, lignes: LigneRemise[]): Remise {
  const cheques = lignes.filter((l) => l.mode === "cheque");
  const somme = (l: LigneRemise[]) => l.reduce((total, x) => total + x.montantCentimes, 0);
  const chequesCentimes = somme(cheques);
  const especesCentimes = somme(lignes.filter((l) => l.mode === "especes"));
  return {
    id,
    date,
    lignes,
    nombreCheques: cheques.length,
    chequesCentimes,
    especesCentimes,
    totalCentimes: chequesCentimes + especesCentimes,
  };
}

export function gestionRemises(base: DatabaseSync, horloge: () => Date) {
  function aRemettre(): LigneRemise[] {
    // Une facture annulée depuis son règlement n'a plus rien à remettre.
    return base
      .prepare(
        `SELECT ${colonnes}
         WHERE r.remise_id IS NULL AND r.mode IN ('cheque', 'especes')
         AND f.annule_id IS NULL AND NOT EXISTS (SELECT 1 FROM facture a WHERE a.annule_id = f.id)
         ORDER BY r.date, f.id`,
      )
      .all() as unknown as LigneRemise[];
  }

  function lire(id: number): Remise {
    const remise = base.prepare("SELECT id, date FROM remise WHERE id = ?").get(id);
    if (!remise) throw new Error("Remise introuvable.");
    const lignes = base
      .prepare(`SELECT ${colonnes} WHERE r.remise_id = ? ORDER BY r.mode DESC, r.date, f.id`)
      .all(id) as unknown as LigneRemise[];
    return remiseDe(id, String(remise.date), lignes);
  }

  return {
    /** Les chèques et espèces reçus, pas encore remis à la banque. */
    reglementsARemettre: aRemettre,

    /**
     * Remet à la banque les règlements choisis, à la date donnée : ils sont alors « remis » et
     * ne figurent plus dans la liste. Une remise ne se modifie pas.
     */
    creerRemise(date: string, factureIds: number[]): Remise {
      if (!estUneDate(date)) throw new Error("La date de la remise n'est pas valide.");
      if (date > jour(horloge())) throw new Error("La date de la remise est dans le futur.");
      const choisies = [...new Set(factureIds)];
      if (choisies.length === 0) throw new Error("Choisissez au moins un règlement à remettre.");
      const disponibles = aRemettre();
      for (const id of choisies) {
        const ligne = disponibles.find((l) => l.factureId === id);
        if (!ligne) throw new Error("Ce règlement n'est pas à remettre : déjà remis, annulé ou ni chèque ni espèces.");
        if (ligne.date > date) throw new Error("Une remise ne peut pas précéder le règlement qu'elle contient.");
      }

      base.exec("BEGIN IMMEDIATE");
      try {
        const { lastInsertRowid } = base.prepare("INSERT INTO remise (date) VALUES (?)").run(date);
        const marquer = base.prepare("UPDATE reglement SET remise_id = ? WHERE facture_id = ?");
        for (const id of choisies) marquer.run(Number(lastInsertRowid), id);
        base.exec("COMMIT");
        return lire(Number(lastInsertRowid));
      } catch (erreur) {
        if (base.isTransaction) base.exec("ROLLBACK");
        throw erreur;
      }
    },

    /** De la plus récente à la plus ancienne. */
    listerRemises(): Remise[] {
      return base
        .prepare("SELECT id FROM remise ORDER BY date DESC, id DESC")
        .all()
        .map((r) => lire(Number(r.id)));
    },

    /** Le bordereau : ce qui a été remis, tel qu'il l'a été. */
    lireRemise: lire,
  };
}
