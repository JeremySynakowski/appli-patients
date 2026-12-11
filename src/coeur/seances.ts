import type { DatabaseSync } from "node:sqlite";
import { estUneDate } from "./dates";
import { estFacturee } from "./enVigueur";
import type { Compte, SaisieSeance, Seance, TypeSeance } from "./types";

const selection = `SELECT id, patient_id AS patientId, praticien_id AS praticienId, date, motif,
  compte_rendu AS compteRendu, type_id AS typeId, heure, eva_avant AS evaAvant, eva_apres AS evaApres,
  importante FROM seance`;

function verifierEva(valeur: number | null = null): number | null {
  if (valeur !== null && !(Number.isInteger(valeur) && valeur >= 0 && valeur <= 10)) {
    throw new Error("L'EVA va de 0 à 10.");
  }
  return valeur;
}

interface Dependances {
  lirePatient(id: number): unknown;
  lireCompte(id: number): Compte;
  compteConnecte(): Compte;
  lireType(id: number): TypeSeance;
}

export function gestionSeances(base: DatabaseSync, dependances: Dependances) {
  /** `typeActuel` : celui que la séance porte déjà, qu'elle peut garder même désactivé. */
  function normaliser(saisie: SaisieSeance, typeActuel: number | null = null): Required<SaisieSeance> {
    if (!estUneDate(saisie.date)) throw new Error("La date de la séance n'est pas valide.");
    const motif = saisie.motif.trim();
    if (!motif) throw new Error("Le motif est obligatoire.");
    const typeId = saisie.typeId ?? null;
    if (typeId !== null && typeId !== typeActuel && !dependances.lireType(typeId).actif) {
      throw new Error("Ce type de consultation n'est plus proposé.");
    }
    const heure = saisie.heure ?? "";
    if (heure && !/^([01]\d|2[0-3]):[0-5]\d$/.test(heure)) throw new Error("L'heure de la séance n'est pas valide.");
    return {
      date: saisie.date,
      motif,
      compteRendu: (saisie.compteRendu ?? "").trim(),
      typeId,
      heure,
      evaAvant: verifierEva(saisie.evaAvant),
      evaApres: verifierEva(saisie.evaApres),
      importante: saisie.importante ?? false,
    };
  }

  /** Les valeurs d'une saisie, dans l'ordre des colonnes ci-dessous. */
  const colonnes = "date, motif, compte_rendu, type_id, heure, eva_avant, eva_apres, importante";
  const valeurs = (s: Required<SaisieSeance>) => [
    s.date,
    s.motif,
    s.compteRendu,
    s.typeId,
    s.heure,
    s.evaAvant,
    s.evaApres,
    Number(s.importante),
  ];

  type Ligne = Omit<Seance, "praticienNom" | "typeNom">;
  const completer = (ligne: Ligne): Seance => ({
    ...ligne,
    importante: Boolean(ligne.importante),
    praticienNom: dependances.lireCompte(ligne.praticienId).nom,
    typeNom: ligne.typeId === null ? "" : dependances.lireType(ligne.typeId).nom,
  });

  function lire(id: number): Seance {
    const ligne = base.prepare(`${selection} WHERE id = ?`).get(id) as unknown as Ligne | undefined;
    if (!ligne) throw new Error("Séance introuvable.");
    return completer(ligne);
  }

  /** Un remplaçant ne touche qu'à ses propres séances. */
  function exigerDroitSur(id: number): Seance {
    const seance = lire(id);
    const compte = dependances.compteConnecte();
    if (compte.role !== "admin" && compte.id !== seance.praticienId) {
      throw new Error("Seuls son praticien et le titulaire peuvent modifier ou supprimer cette séance.");
    }
    return seance;
  }

  return {
    lireSeance: lire,

    /** L'historique d'un patient, de la séance la plus récente à la plus ancienne. */
    listerSeances(patientId: number): Seance[] {
      const lignes = base
        .prepare(`${selection} WHERE patient_id = ? ORDER BY date DESC, heure DESC, id DESC`)
        .all(patientId) as unknown as Ligne[];
      return lignes.map(completer);
    },

    creerSeance(patientId: number, saisie: SaisieSeance): Seance {
      dependances.lirePatient(patientId);
      const champs = valeurs(normaliser(saisie));
      const { lastInsertRowid } = base
        .prepare(`INSERT INTO seance (patient_id, praticien_id, ${colonnes}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(patientId, dependances.compteConnecte().id, ...champs);
      return lire(Number(lastInsertRowid));
    },

    modifierSeance(id: number, saisie: SaisieSeance): Seance {
      const { typeId: typeActuel } = exigerDroitSur(id);
      base
        .prepare(`UPDATE seance SET (${colonnes}) = (?, ?, ?, ?, ?, ?, ?, ?) WHERE id = ?`)
        .run(...valeurs(normaliser(saisie, typeActuel)), id);
      return lire(id);
    },

    supprimerSeance(id: number): void {
      exigerDroitSur(id);
      if (estFacturee(base, id)) {
        throw new Error("Cette séance a été facturée : elle ne peut pas être supprimée.");
      }
      base.prepare("DELETE FROM seance WHERE id = ?").run(id);
    },
  };
}
