import type { DatabaseSync } from "node:sqlite";
import type { Champs } from "./champs";
import { estUneDate } from "./dates";
import { estFacturee } from "./enVigueur";
import type { Compte, SaisieSeance, Seance, TypeSeance } from "./types";

const selection = `SELECT id, patient_id AS patientId, praticien_id AS praticienId, date, motif,
  compte_rendu AS compteRendu, type_id AS typeId, heure, eva_avant AS evaAvant, eva_apres AS evaApres,
  importante, gratuite, motif_gratuite AS motifGratuite FROM seance`;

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
  champs: Champs;
}

export function gestionSeances(base: DatabaseSync, dependances: Dependances) {
  /** `typeActuel` : celui que la séance porte déjà, qu'elle peut garder même désactivé. */
  function normaliser(saisie: SaisieSeance, typeActuel: number | null = null) {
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
  const valeurs = (s: ReturnType<typeof normaliser>) => [
    s.date,
    s.motif,
    s.compteRendu,
    s.typeId,
    s.heure,
    s.evaAvant,
    s.evaApres,
    Number(s.importante),
  ];

  type Ligne = Omit<Seance, "praticienNom" | "typeNom" | "personnalises">;
  const completer = (ligne: Ligne): Seance => ({
    ...ligne,
    importante: Boolean(ligne.importante),
    gratuite: Boolean(ligne.gratuite),
    praticienNom: dependances.lireCompte(ligne.praticienId).nom,
    typeNom: ligne.typeId === null ? "" : dependances.lireType(ligne.typeId).nom,
    personnalises: dependances.champs.lireValeurs("seance", ligne.id),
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
      const seance = normaliser(saisie);
      const praticienId = dependances.compteConnecte().id;
      const id = dependances.champs.enregistrer("seance", seance.typeId, saisie.personnalises ?? {}, {}, () => {
        const { lastInsertRowid } = base
          .prepare(`INSERT INTO seance (patient_id, praticien_id, ${colonnes}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(patientId, praticienId, ...valeurs(seance));
        return Number(lastInsertRowid);
      });
      return lire(id);
    },

    modifierSeance(id: number, saisie: SaisieSeance): Seance {
      const { typeId: typeActuel, personnalises: actuelles } = exigerDroitSur(id);
      const seance = normaliser(saisie, typeActuel);
      dependances.champs.enregistrer("seance", seance.typeId, saisie.personnalises ?? {}, actuelles, () => {
        base
          .prepare(`UPDATE seance SET (${colonnes}) = (?, ?, ?, ?, ?, ?, ?, ?) WHERE id = ?`)
          .run(...valeurs(seance), id);
        return id;
      });
      return lire(id);
    },

    /**
     * Marque la séance gratuite (avec un commentaire facultatif) ou de nouveau payante, qui efface le commentaire.
     * Une séance facturée ne devient pas gratuite : il faut d'abord annuler sa facture.
     */
    marquerSeanceGratuite(id: number, gratuite: boolean, motif = ""): Seance {
      exigerDroitSur(id);
      if (gratuite && estFacturee(base, id)) {
        throw new Error("Cette séance a été facturée : elle ne peut pas être gratuite. Annulez d'abord sa facture.");
      }
      base
        .prepare("UPDATE seance SET gratuite = ?, motif_gratuite = ? WHERE id = ?")
        .run(Number(gratuite), gratuite ? motif.trim() : "", id);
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
