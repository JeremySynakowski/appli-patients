import type { DatabaseSync } from "node:sqlite";
import { estUneDate, moisRevolus } from "./dates";
import { praticienVisible, type Dependances as DroitsPraticien } from "./frequentation";
import type { Statistiques, TrancheAge, TypeSeance } from "./types";

interface Dependances extends DroitsPraticien {
  lireType(id: number): TypeSeance;
}

/** Âges révolus : de 0 à moins de 5 ans, de 5 à moins de 20 ans, etc. */
export const tranches: Array<{ libelle: TrancheAge; avant: number }> = [
  { libelle: "0-5 ans", avant: 5 },
  { libelle: "5-20 ans", avant: 20 },
  { libelle: "20-40 ans", avant: 40 },
  { libelle: "40-60 ans", avant: 60 },
  { libelle: "Plus de 60 ans", avant: Infinity },
];

export function gestionStatistiques(base: DatabaseSync, dependances: Dependances) {
  return {
    /**
     * Des nombres, jamais de montants ni de noms. Entre deux jours compris, pour tout le cabinet,
     * un praticien (titulaire) ou soi seul (remplaçant). L'âge d'un patient est celui qu'il avait
     * à sa dernière séance de la période.
     */
    statistiques(du: string, au: string, praticienId: number | null = null): Statistiques {
      if (!estUneDate(du) || !estUneDate(au) || du > au) throw new Error("La période n'est pas valide.");
      const filtre = praticienVisible(dependances, praticienId);

      const vus = base
        .prepare(
          `SELECT p.date_naissance AS naissance, p.sexe AS sexe, MAX(s.date) AS derniere
           FROM seance s JOIN patient p ON p.id = s.patient_id
           WHERE s.date BETWEEN ? AND ? AND (? IS NULL OR s.praticien_id = ?)
           GROUP BY p.id`,
        )
        .all(du, au, filtre, filtre) as unknown as Array<{ naissance: string; sexe: string; derniere: string }>;

      const parAge = [...tranches.map((t) => ({ tranche: t.libelle as TrancheAge | "Non renseigné", nombre: 0 })), { tranche: "Non renseigné" as const, nombre: 0 }];
      const parSexe = { femmes: 0, hommes: 0, nonRenseigne: 0 };
      for (const v of vus) {
        if (v.sexe === "F") parSexe.femmes++;
        else if (v.sexe === "M") parSexe.hommes++;
        else parSexe.nonRenseigne++;
        if (!v.naissance) {
          parAge[parAge.length - 1]!.nombre++;
          continue;
        }
        const ans = Math.floor(moisRevolus(v.naissance, v.derniere) / 12);
        parAge[tranches.findIndex((t) => ans < t.avant)]!.nombre++;
      }

      const lignesTypes = base
        .prepare(
          `SELECT type_id AS typeId, COUNT(*) AS nombre FROM seance
           WHERE date BETWEEN ? AND ? AND (? IS NULL OR praticien_id = ?) GROUP BY type_id`,
        )
        .all(du, au, filtre, filtre) as unknown as Array<{ typeId: number | null; nombre: number }>;
      const parType = lignesTypes
        .map((l) => ({ typeId: l.typeId, nom: l.typeId === null ? "Sans type" : dependances.lireType(l.typeId).nom, nombre: l.nombre }))
        .sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, "fr"));

      return {
        patientsVus: vus.length,
        nombreSeances: lignesTypes.reduce((t, l) => t + l.nombre, 0),
        parAge,
        parSexe,
        parType,
        praticienId: filtre,
      };
    },
  };
}
