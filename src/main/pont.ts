import type { Coeur } from "../coeur";

/** Les opérations du cœur métier que l'interface a le droit d'appeler. */
export const operations = [
  "accueil",
  "tableauDeBord",
  "repartitionPatients",
  "frequentation",
  "statistiques",
  "etatAcces",
  "creerCode",
  "deverrouiller",
  "reinitialiserCode",
  "changerCode",
  "comptesDeConnexion",
  "compteConnecte",
  "deconnecter",
  "listerComptes",
  "creerCompte",
  "renommerCompte",
  "changerCodeCompte",
  "desactiverCompte",
  "reactiverCompte",
  "listerPatients",
  "listerPatientsArchives",
  "resumesPatients",
  "archiverPatient",
  "reactiverPatient",
  "supprimerPatient",
  "lirePatient",
  "creerPatient",
  "modifierPatient",
  "chercherDoublons",
  "lierPatients",
  "listerLiens",
  "supprimerLien",
  "listerSeances",
  "creerSeance",
  "modifierSeance",
  "supprimerSeance",
  "listerDocuments",
  "joindreDocument",
  "renommerDocument",
  "retirerDocument",
  "preremplirCompteRendu",
  "compteRendu",
  "listerTypesSeance",
  "creerTypeSeance",
  "modifierTypeSeance",
  "deplacerTypeSeance",
  "desactiverTypeSeance",
  "reactiverTypeSeance",
  "listerChamps",
  "creerChamp",
  "modifierChamp",
  "deplacerChamp",
  "placerChamp",
  "annulerDernierChangementChamp",
  "masquerChamp",
  "afficherChamp",
  "listerAppareils",
  "lireAntecedentsAppareils",
  "enregistrerAntecedentsAppareils",
  "placerAppareil",
  "compterUtilisationsAppareils",
  "annulerDernierChangementAppareil",
  "creerAppareil",
  "renommerAppareil",
  "deplacerAppareil",
  "masquerAppareil",
  "afficherAppareil",
  "etatSauvegarde",
  "configurerSauvegarde",
  "sauvegarder",
  "lirePraticien",
  "enregistrerPraticien",
  "preparerFacture",
  "emettreFacture",
  "facturerEtEncaisser",
  "listerFactures",
  "lireFacture",
  "facturesDesSeances",
  "annulerFacture",
  "enregistrerReglement",
  "facturesEnAttente",
  "rechercherFactures",
  "compta",
  "exporterCompta",
  "retrocessions",
  "reglementsARemettre",
  "creerRemise",
  "listerRemises",
  "lireRemise",
  "reglerRetrocession",
  "restaurerSauvegarde",
  "verificationNumerotation",
  "confirmerNumerotation",
] as const satisfies ReadonlyArray<keyof Coeur>;

export type Operation = (typeof operations)[number];

/** Ce que l'interface voit sous `window.coeur`. */
export type PontCoeur = {
  [O in Operation]: (...args: Parameters<Coeur[O]>) => Promise<ReturnType<Coeur[O]>>;
};

export type Reponse = { ok: true; valeur: unknown } | { ok: false; message: string };

/** Ce que l'interface demande au système, hors cœur métier, sous `window.systeme`. */
export interface PontSysteme {
  /** Boîte de dialogue de Windows ; rend "" si l'on annule. */
  choisirDossier(): Promise<string>;
  /** Idem, pour désigner un fichier de sauvegarde. */
  choisirSauvegarde(): Promise<string>;
  /** Idem, pour désigner un PDF ou une image à joindre à un patient. */
  choisirDocument(): Promise<string>;
  /** Ouvre un document dans le lecteur du système ; l'interface n'envoie que son numéro. */
  ouvrirDocument(id: number): Promise<void>;
  /** Enregistre la page en PDF là où l'on choisit ; rend le chemin, ou "" si l'on annule. */
  enregistrerPdf(nomPropose: string): Promise<string>;
  /** Demande où enregistrer un classeur Excel ; rend le chemin, ou "" si l'on annule. */
  choisirExcel(nomPropose: string): Promise<string>;
  /** Ouvre la boîte d'impression. */
  imprimer(): Promise<void>;
}
