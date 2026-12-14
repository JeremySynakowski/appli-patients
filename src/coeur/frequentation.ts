import type { DatabaseSync } from "node:sqlite";
import { jour } from "./dates";
import type { Compte, Frequentation } from "./types";

export interface Dependances {
  lireCompte(id: number): Compte;
  compteConnecte(): Compte;
}

/**
 * Le praticien dont on compte les séances : le titulaire choisit (rien = tout le cabinet),
 * un remplaçant ne voit que les siennes.
 */
export function praticienVisible(dependances: Dependances, praticienId: number | null): number | null {
  const compte = dependances.compteConnecte();
  if (compte.role !== "admin" && praticienId !== null && praticienId !== compte.id) {
    throw new Error("Vous ne pouvez voir que vos propres séances.");
  }
  const filtre = compte.role === "admin" ? praticienId : compte.id;
  if (filtre !== null) dependances.lireCompte(filtre);
  return filtre;
}

export function gestionFrequentation(base: DatabaseSync, horloge: () => Date, dependances: Dependances) {
  return {
    /**
     * Le nombre de séances, jamais un montant. Le titulaire voit tout le cabinet, ou un praticien
     * s'il le choisit ; un remplaçant ne voit que les siennes.
     * `anneesComparees` : les années à tracer en plus de l'année en cours.
     */
    frequentation(praticienId: number | null = null, anneesComparees: number[] = []): Frequentation {
      const filtre = praticienVisible(dependances, praticienId);

      const aujourdhui = jour(horloge());
      const annee = Number(aujourdhui.slice(0, 4));
      const moisCourant = Number(aujourdhui.slice(5, 7));
      if (anneesComparees.some((a) => !Number.isInteger(a) || a < 1900 || a >= annee)) {
        throw new Error("Une année comparée doit être antérieure à l'année en cours.");
      }

      const lignes = base
        .prepare(
          `SELECT substr(date, 1, 7) AS mois, COUNT(*) AS nombre FROM seance
           WHERE (? IS NULL OR praticien_id = ?) GROUP BY mois`,
        )
        .all(filtre, filtre) as unknown as Array<{ mois: string; nombre: number }>;
      const parMois = new Map(lignes.map((l) => [l.mois, l.nombre]));
      const nombreDe = (a: number, m: number) => parMois.get(`${a}-${String(m).padStart(2, "0")}`) ?? 0;

      const dernier = moisCourant === 1 ? { annee: annee - 1, mois: 12 } : { annee, mois: moisCourant - 1 };
      const comparer = ({ annee: a, mois: m }: { annee: number; mois: number }) => {
        const nombre = nombreDe(a, m);
        const precedent = nombreDe(a - 1, m);
        return { annee: a, mois: m, nombre, memeMoisAnneePrecedente: precedent, ecart: nombre - precedent };
      };

      const annees = [...new Set([annee, ...anneesComparees])].sort((a, b) => b - a);
      const courbes = annees.map((a) => ({
        annee: a,
        // Les mois à venir de l'année en cours n'ont pas de valeur.
        mois: Array.from({ length: 12 }, (_, i) => (a === annee && i + 1 > moisCourant ? null : nombreDe(a, i + 1))),
      }));
      const anneesDisponibles = [...new Set(lignes.map((l) => Number(l.mois.slice(0, 4))))]
        .filter((a) => a < annee)
        .sort((a, b) => b - a);

      return {
        moisDernier: comparer(dernier),
        moisEnCours: comparer({ annee, mois: moisCourant }),
        courbes,
        anneesDisponibles,
        praticienId: filtre,
      };
    },
  };
}
