import type { DatabaseSync } from "node:sqlite";

/** Valeurs uniques de l'application, rangées par clé. */
export function gestionReglages(base: DatabaseSync) {
  return {
    lire(cle: string): string | undefined {
      const ligne = base.prepare("SELECT valeur FROM reglage WHERE cle = ?").get(cle);
      return ligne ? String(ligne.valeur) : undefined;
    },
    ecrire(cle: string, valeur: string): void {
      base
        .prepare("INSERT INTO reglage (cle, valeur) VALUES (?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur")
        .run(cle, valeur);
    },
  };
}

export type Reglages = ReturnType<typeof gestionReglages>;
