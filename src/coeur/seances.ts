import type { DatabaseSync } from "node:sqlite";
import { estUneDate } from "./dates";
import type { SaisieSeance, Seance } from "./types";

const selection =
  "SELECT id, patient_id AS patientId, date, motif, compte_rendu AS compteRendu FROM seance";

export function gestionSeances(base: DatabaseSync, verifierPatient: (id: number) => void) {
  function normaliser(saisie: SaisieSeance): Required<SaisieSeance> {
    if (!estUneDate(saisie.date)) throw new Error("La date de la séance n'est pas valide.");
    const motif = saisie.motif.trim();
    if (!motif) throw new Error("Le motif est obligatoire.");
    return { date: saisie.date, motif, compteRendu: (saisie.compteRendu ?? "").trim() };
  }

  function lire(id: number): Seance {
    const seance = base.prepare(`${selection} WHERE id = ?`).get(id) as unknown as Seance | undefined;
    if (!seance) throw new Error("Séance introuvable.");
    return { ...seance };
  }

  return {
    lireSeance: lire,

    /** L'historique d'un patient, de la séance la plus récente à la plus ancienne. */
    listerSeances(patientId: number): Seance[] {
      const seances = base
        .prepare(`${selection} WHERE patient_id = ? ORDER BY date DESC, id DESC`)
        .all(patientId) as unknown as Seance[];
      return seances.map((s) => ({ ...s }));
    },

    creerSeance(patientId: number, saisie: SaisieSeance): Seance {
      verifierPatient(patientId);
      const { date, motif, compteRendu } = normaliser(saisie);
      const { lastInsertRowid } = base
        .prepare("INSERT INTO seance (patient_id, date, motif, compte_rendu) VALUES (?, ?, ?, ?)")
        .run(patientId, date, motif, compteRendu);
      return lire(Number(lastInsertRowid));
    },

    modifierSeance(id: number, saisie: SaisieSeance): Seance {
      lire(id);
      const { date, motif, compteRendu } = normaliser(saisie);
      base
        .prepare("UPDATE seance SET date = ?, motif = ?, compte_rendu = ? WHERE id = ?")
        .run(date, motif, compteRendu, id);
      return lire(id);
    },

    supprimerSeance(id: number): void {
      lire(id);
      if (base.prepare("SELECT 1 FROM facture WHERE seance_id = ?").get(id)) {
        throw new Error("Cette séance a été facturée : elle ne peut pas être supprimée.");
      }
      base.prepare("DELETE FROM seance WHERE id = ?").run(id);
    },
  };
}
