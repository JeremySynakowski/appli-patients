import { gestionAcces, proteger } from "./acces";
import { gestionAntecedentsAppareils } from "./antecedentsAppareils";
import { ouvrirBase } from "./base";
import { gestionChamps } from "./champs";
import { gestionCompta } from "./compta";
import { gestionCompteRendu } from "./compteRendu";
import { gestionComptes } from "./comptes";
import { gestionDocuments } from "./documents";
import { gestionFactures } from "./factures";
import { gestionFrequentation } from "./frequentation";
import { gestionLiens } from "./liens";
import { migrations as migrationsDuProduit } from "./migrations";
import { gestionPatients } from "./patients";
import { gestionPraticien } from "./praticien";
import { gestionReglages } from "./reglages";
import { gestionReglements } from "./reglements";
import { gestionRemises } from "./remises";
import { gestionRetrocessions } from "./retrocessions";
import { restaurer } from "./restauration";
import { gestionSauvegarde, type Coffre } from "./sauvegarde";
import { gestionSeances } from "./seances";
import { gestionRechercheFactures } from "./rechercheFactures";
import { gestionStatistiques } from "./statistiques";
import { gestionTableauDeBord } from "./tableauDeBord";
import { gestionTypesSeance } from "./typesSeance";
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

  const comptes = gestionComptes(base, reglages);
  const acces = gestionAcces(base, reglages, comptes);
  const typesSeance = gestionTypesSeance(base);
  const champs = gestionChamps(base, { lireType: typesSeance.lire });
  const patients = gestionPatients(base, horloge, champs);
  const antecedentsAppareils = gestionAntecedentsAppareils(base);
  const seances = gestionSeances(base, {
    lireType: typesSeance.lire,
    lirePatient: patients.lirePatient,
    lireCompte: comptes.lire,
    compteConnecte: acces.compte,
    champs,
  });
  const liens = gestionLiens(base, { lirePatient: patients.lirePatient });
  const sauvegarde = gestionSauvegarde(base, reglages, dossierDonnees, horloge, coffre);
  const praticien = gestionPraticien(reglages);
  const factures = gestionFactures(base, reglages, horloge, {
    lirePraticien: praticien.lirePraticien,
    lirePatient: patients.lirePatient,
    lireSeance: seances.lireSeance,
    lireType: typesSeance.lire,
    lireCompte: comptes.lire,
    compteConnecte: acces.compte,
    parentsDe: liens.parentsDe,
  });
  const reglements = gestionReglements(base, horloge, factures);
  const compta = gestionCompta(base, {
    listerFactures: factures.listerFactures,
    listerComptes: comptes.lister,
    tarifCabinetCentimes: () => praticien.lirePraticien().tarifCentimes,
  });
  const compteRendu = gestionCompteRendu({
    lireType: typesSeance.lire,
    lirePatient: patients.lirePatient,
    lireSeance: seances.lireSeance,
    lirePraticien: praticien.lirePraticien,
    listerChamps: champs.lister,
  });
  const documents = gestionDocuments(base, horloge, dossierDonnees, {
    lirePatient: patients.lirePatient,
    lireSeance: seances.lireSeance,
    lireCompte: comptes.lire,
    compteConnecte: acces.compte,
  });
  const { nettoyer: nettoyerDocuments, extraireDocument, ...operationsDocuments } = documents;
  const rechercheFactures = gestionRechercheFactures({ listerFactures: factures.listerFactures });
  const remises = gestionRemises(base, horloge);
  const retrocessions = gestionRetrocessions(base, {
    compta: compta.compta,
    listerComptes: comptes.lister,
    tauxRetrocession: comptes.tauxRetrocession,
  });
  const frequentation = gestionFrequentation(base, horloge, {
    lireCompte: comptes.lire,
    compteConnecte: acces.compte,
  });
  const statistiques = gestionStatistiques(base, {
    lireCompte: comptes.lire,
    compteConnecte: acces.compte,
    lireType: typesSeance.lire,
  });
  const tableauDeBord = gestionTableauDeBord(base, horloge, {
    compteConnecte: acces.compte,
    compta: compta.compta,
    facturesEnAttente: reglements.facturesEnAttente,
  });
  const { archiverPatient, reactiverPatient, supprimerPatient, ...fiches } = patients;
  const retraits = { archiverPatient, reactiverPatient, supprimerPatient };
  // Ouvertes aux remplaçants pour leurs propres séances : le droit est vérifié dans les factures.
  // Facturer et noter le mode de règlement du jour en font partie : un remplaçant dit comment il a été payé.
  const { preparerFacture, emettreFacture, facturerEtEncaisser, lireFacture, facturesDesSeances, ...gestionDesFactures } =
    factures;
  const facturation = { preparerFacture, emettreFacture, facturerEtEncaisser, lireFacture, facturesDesSeances };
  // Réservée au cœur : l'interface n'a pas à l'appeler.
  const { lireSeance: _, ...operationsSeances } = seances;

  return {
    ...acces.operations,
    // Tout ce qui touche aux dossiers n'est disponible qu'une fois déverrouillé.
    ...proteger(fiches, acces.exigerOuvert),
    ...proteger(operationsSeances, acces.exigerOuvert),
    ...proteger({ listerTypesSeance: typesSeance.lister, listerChamps: champs.lister }, acces.exigerOuvert),
    // Les antécédents par appareil se lisent et se notent sur la fiche : tout praticien connecté le peut.
    ...proteger(
      {
        listerAppareils: antecedentsAppareils.listerAppareils,
        lireAntecedentsAppareils: antecedentsAppareils.lireAntecedentsAppareils,
        enregistrerAntecedentsAppareils: antecedentsAppareils.enregistrerAntecedentsAppareils,
      },
      acces.exigerOuvert,
    ),
    ...proteger(facturation, acces.exigerOuvert),
    ...proteger(compteRendu, acces.exigerOuvert),
    // Relier des fiches est un geste de saisie, ouvert comme la modification d'une fiche.
    ...proteger({ lierPatients: liens.lierPatients, listerLiens: liens.listerLiens, supprimerLien: liens.supprimerLien }, acces.exigerOuvert),
    ...proteger(operationsDocuments, acces.exigerOuvert),
    // Pas dans le pont : seul le processus principal l'appelle, pour ouvrir le fichier dans un lecteur.
    ...proteger({ extraireDocument }, acces.exigerOuvert),
    // Ouverte aux remplaçants, qui ne voient que leurs séances : le droit est vérifié dans le calcul.
    ...proteger(frequentation, acces.exigerOuvert),
    ...proteger(statistiques, acces.exigerOuvert),
    ...proteger(tableauDeBord, acces.exigerOuvert),
    // Le reste est réservé au titulaire.
    ...proteger(retraits, acces.exigerAdmin),
    ...proteger(praticien, acces.exigerAdmin),
    ...proteger(gestionDesFactures, acces.exigerAdmin),
    ...proteger(reglements, acces.exigerAdmin),
    ...proteger(compta, acces.exigerAdmin),
    ...proteger(rechercheFactures, acces.exigerAdmin),
    ...proteger(retrocessions, acces.exigerAdmin),
    ...proteger(remises, acces.exigerAdmin),
    ...proteger(sauvegarde, acces.exigerAdmin),
    ...proteger(comptes.administration, acces.exigerAdmin),
    ...proteger(typesSeance.administration, acces.exigerAdmin),
    ...proteger(champs.administration, acces.exigerAdmin),
    ...proteger(antecedentsAppareils.administration, acces.exigerAdmin),
    /**
     * Appelée en quittant : sauvegarde si une session a été ouverte. Ne lève jamais
     * d'erreur, pour ne pas empêcher la fermeture ; rend le message d'échec, ou "".
     */
    sauvegarderALaFermeture(): string {
      if (!acces.aServi() || !sauvegarde.etatSauvegarde().configuree) return "";
      try {
        sauvegarde.sauvegarder();
        return "";
      } catch (erreur) {
        return erreur instanceof Error ? erreur.message : String(erreur);
      }
    },
    /**
     * Possible au premier lancement, ou pour le titulaire. Ferme le cœur :
     * il faut le rouvrir pour lire les données restaurées.
     */
    restaurerSauvegarde(chemin: string, motDePasse: string): void {
      if (acces.operations.etatAcces() !== "a_creer") acces.exigerAdmin();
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
      nettoyerDocuments();
      if (base.isOpen) base.close();
    },
  };
}
