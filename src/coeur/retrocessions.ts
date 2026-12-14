import type { DatabaseSync } from "node:sqlite";
import type { Compta, Compte, Retrocession } from "./types";

interface Dependances {
  compta(du: string, au: string): Compta;
  listerComptes(): Compte[];
  tauxRetrocession(id: number): number;
}

export function gestionRetrocessions(base: DatabaseSync, { compta, listerComptes, tauxRetrocession }: Dependances) {
  return {
    /**
     * Ce que le titulaire doit à chaque remplaçant pour un mois « AAAA-MM », au taux en vigueur.
     * L'encaissé est celui de la compta : selon la date de règlement, sans les factures annulées.
     */
    retrocessions(mois: string): Retrocession[] {
      const [, annee, numero] = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mois) ?? [];
      if (!annee) throw new Error("Le mois n'est pas valide.");
      const dernierJour = new Date(Date.UTC(Number(annee), Number(numero), 0)).getUTCDate();
      const du = `${mois}-01`;
      const au = `${mois}-${String(dernierJour).padStart(2, "0")}`;

      const { parPraticien } = compta(du, au);
      const seances = new Map(
        (
          base
            .prepare("SELECT praticien_id AS id, COUNT(*) AS nombre FROM seance WHERE date BETWEEN ? AND ? AND gratuite = 0 GROUP BY praticien_id")
            .all(du, au) as unknown as Array<{ id: number; nombre: number }>
        ).map((l) => [l.id, l.nombre]),
      );

      return (
        listerComptes()
          .filter((c) => c.role === "remplacant")
          .map((c) => {
            const taux = tauxRetrocession(c.id);
            const encaisseCentimes = parPraticien.find((p) => p.praticienId === c.id)?.encaisseCentimes ?? 0;
            return {
              praticienId: c.id,
              nom: c.nom,
              tauxPourcent: taux,
              nombreSeances: seances.get(c.id) ?? 0,
              encaisseCentimes,
              retrocessionCentimes: Math.round((encaisseCentimes * taux) / 100),
              actif: c.actif,
            };
          })
          // Un ancien remplaçant n'apparaît que pour les mois où il a travaillé.
          .filter((r) => r.actif || r.nombreSeances > 0 || r.encaisseCentimes > 0)
          .map(({ actif: _, ...r }) => r)
      );
    },
  };
}
