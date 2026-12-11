import type { DatabaseSync } from "node:sqlite";

/** Vrai si la séance a une facture qu'aucun avoir n'a annulée. */
export function estFacturee(base: DatabaseSync, seanceId: number): boolean {
  const ligne = base
    .prepare(
      `SELECT 1 FROM facture f WHERE f.seance_id = ? AND f.annule_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM facture avoir WHERE avoir.annule_id = f.id)`,
    )
    .get(seanceId);
  return ligne !== undefined;
}
