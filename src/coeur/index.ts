import { gestionAcces, proteger } from "./acces";
import { ouvrirBase } from "./base";
import { gestionFactures } from "./factures";
import { migrations as migrationsDuProduit } from "./migrations";
import { gestionPatients } from "./patients";
import { gestionPraticien } from "./praticien";
import { gestionReglages } from "./reglages";
import { gestionReglements } from "./reglements";
import { restaurer } from "./restauration";
import { gestionSauvegarde, type Coffre } from "./sauvegarde";
import { gestionSeances } from "./seances";
import type { Accueil } from "./types";

export type { Coffre } from "./sauvegarde";
export type * from "./types";

export interface OptionsCoeur {
  dossierDonnees: string;
  horloge: () => Date;
  /** Protège la clé de sauvegarde sur ce poste. */
  coffre?: Coffre;
  /** Remplacé uniquement par les tests de migration. */
  migrations?: readonly string[];
}

/** Seule porte d'entrée vers les données : l'interface ne passe que par ici. */
export type Coeur = ReturnType<typeof ouvrirCoeur>;

const sansCoffre: Coffre = {
  proteger() {
    throw new Error("La protection du système n'est pas disponible sur ce poste.");
  },
  reveler() {
    throw new Error("La protection du système n'est pas disponible sur ce poste.");
  },
};

export function ouvrirCoeur({
  dossierDonnees,
  horloge,
  migrations = migrationsDuProduit,
  coffre = sansCoffre,
}: OptionsCoeur) {
  const base = ouvrirBase(dossierDonnees, migrations, horloge);
  const reglages = gestionReglages(base);
  if (!reglages.lire("mise_en_service")) reglages.ecrire("mise_en_service", horloge().toISOString());

  const acces = gestionAcces(base, reglages);
  const patients = gestionPatients(base, horloge);
  const seances = gestionSeances(base, patients.lirePatient);
  const sauvegarde = gestionSauvegarde(base, reglages, dossierDonnees, horloge, coffre);
  const praticien = gestionPraticien(reglages);
  const factures = gestionFactures(base, reglages, horloge, {
    lirePraticien: praticien.lirePraticien,
    lirePatient: patients.lirePatient,
    completerAdresse: patients.completerAdresse,
    lireSeance: seances.lireSeance,
  });
  const reglements = gestionReglements(base, horloge, factures);
  // Réservées au cœur : l'interface n'a pas à les appeler.
  const { completerAdresse: _, ...operationsPatients } = patients;
  const { lireSeance: __, ...operationsSeances } = seances;

  return {
    ...acces.operations,
    // Tout ce qui touche aux dossiers n'est disponible qu'une fois déverrouillé.
    ...proteger(operationsPatients, acces.exigerOuvert),
    ...proteger(operationsSeances, acces.exigerOuvert),
    ...proteger(praticien, acces.exigerOuvert),
    ...proteger(factures, acces.exigerOuvert),
    ...proteger(reglements, acces.exigerOuvert),
    ...proteger(sauvegarde, acces.exigerOuvert),
    /**
     * Appelée en quittant : sauvegarde si une session a été ouverte. Ne lève jamais
     * d'erreur, pour ne pas empêcher la fermeture ; rend le message d'échec, ou "".
     */
    sauvegarderALaFermeture(): string {
      if (acces.operations.etatAcces() !== "ouvert" || !sauvegarde.etatSauvegarde().configuree) return "";
      try {
        sauvegarde.sauvegarder();
        return "";
      } catch (erreur) {
        return erreur instanceof Error ? erreur.message : String(erreur);
      }
    },
    /**
     * Possible au premier lancement ou une fois déverrouillé. Ferme le cœur :
     * il faut le rouvrir pour lire les données restaurées.
     */
    restaurerSauvegarde(chemin: string, motDePasse: string): void {
      if (acces.operations.etatAcces() === "verrouille") throw new Error("Application verrouillée.");
      const contexte = { base, dossierDonnees, horloge, coffre, versionDuSchema: migrations.length };
      restaurer(contexte, chemin, motDePasse);
    },
    accueil(): Accueil {
      return { miseEnService: reglages.lire("mise_en_service")! };
    },
    estFerme(): boolean {
      return !base.isOpen;
    },
    fermer(): void {
      if (base.isOpen) base.close();
    },
  };
}
