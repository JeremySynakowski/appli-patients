import { ouvrirBase } from "./base";
import { migrations as migrationsDuProduit } from "./migrations";
import { gestionPatients } from "./patients";
import type { Accueil } from "./types";

export type { Accueil, Patient, SaisiePatient } from "./types";

export interface OptionsCoeur {
  dossierDonnees: string;
  horloge: () => Date;
  /** Remplacé uniquement par les tests de migration. */
  migrations?: readonly string[];
}

/** Seule porte d'entrée vers les données : l'interface ne passe que par ici. */
export type Coeur = ReturnType<typeof ouvrirCoeur>;

export function ouvrirCoeur({
  dossierDonnees,
  horloge,
  migrations = migrationsDuProduit,
}: OptionsCoeur) {
  const base = ouvrirBase(dossierDonnees, migrations, horloge);
  base
    .prepare("INSERT OR IGNORE INTO reglage (cle, valeur) VALUES ('mise_en_service', ?)")
    .run(horloge().toISOString());

  return {
    ...gestionPatients(base, horloge),
    accueil(): Accueil {
      const ligne = base.prepare("SELECT valeur FROM reglage WHERE cle = 'mise_en_service'").get();
      return { miseEnService: String(ligne?.valeur) };
    },
    fermer(): void {
      base.close();
    },
  };
}
