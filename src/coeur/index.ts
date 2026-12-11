import { ouvrirBase } from "./base";
import { migrations as migrationsDuProduit } from "./migrations";
import type { Accueil } from "./types";

export type { Accueil } from "./types";

export interface OptionsCoeur {
  dossierDonnees: string;
  horloge: () => Date;
  /** Remplacé uniquement par les tests de migration. */
  migrations?: readonly string[];
}

/** Seule porte d'entrée vers les données : l'interface ne passe que par ici. */
export interface Coeur {
  accueil(): Accueil;
  fermer(): void;
}

export function ouvrirCoeur({
  dossierDonnees,
  horloge,
  migrations = migrationsDuProduit,
}: OptionsCoeur): Coeur {
  const base = ouvrirBase(dossierDonnees, migrations, horloge);
  base
    .prepare("INSERT OR IGNORE INTO reglage (cle, valeur) VALUES ('mise_en_service', ?)")
    .run(horloge().toISOString());

  return {
    accueil() {
      const ligne = base.prepare("SELECT valeur FROM reglage WHERE cle = 'mise_en_service'").get();
      return { miseEnService: String(ligne?.valeur) };
    },
    fermer() {
      base.close();
    },
  };
}
