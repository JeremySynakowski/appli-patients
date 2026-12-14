import type { DatabaseSync } from "node:sqlite";

/** Vrai si la séance a une facture qui n'a pas été annulée. */
export function estFacturee(base: DatabaseSync, seanceId: number): boolean {
  const ligne = base
    .prepare(
      `SELECT 1 FROM facture f WHERE f.seance_id = ? AND f.annule_id IS NULL AND f.annulee_le IS NULL`,
    )
    .get(seanceId);
  return ligne !== undefined;
}
