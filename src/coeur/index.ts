import { gestionAcces, proteger } from "./acces";
import { ouvrirBase } from "./base";
import { migrations as migrationsDuProduit } from "./migrations";
import { gestionPatients } from "./patients";
import { gestionReglages } from "./reglages";
import { gestionSeances } from "./seances";
import type { Accueil } from "./types";

export type { Accueil, EtatAcces, Patient, SaisiePatient, SaisieSeance, Seance } from "./types";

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
  const reglages = gestionReglages(base);
  if (!reglages.lire("mise_en_service")) reglages.ecrire("mise_en_service", horloge().toISOString());

  const acces = gestionAcces(base, reglages);
  const patients = gestionPatients(base, horloge);
  const seances = gestionSeances(base, patients.lirePatient);

  return {
    ...acces.operations,
    // Tout ce qui touche aux dossiers n'est disponible qu'une fois déverrouillé.
    ...proteger(patients, acces.exigerOuvert),
    ...proteger(seances, acces.exigerOuvert),
    accueil(): Accueil {
      return { miseEnService: reglages.lire("mise_en_service")! };
    },
    fermer(): void {
      base.close();
    },
  };
}
