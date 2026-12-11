export interface Accueil {
  /** Date du premier lancement, au format ISO 8601. */
  miseEnService: string;
}

export interface Patient {
  id: number;
  nom: string;
  nomNaissance: string;
  prenom: string;
  /** AAAA-MM-JJ, ou vide. */
  dateNaissance: string;
  /** Âge révolu en mois, ou rien sans date de naissance. */
  ageEnMois: number | null;
  sexe: "" | "F" | "M";
  /** Plus saisis : conservés pour les fiches qui en avaient. */
  adresse: string;
  codePostal: string;
  ville: string;
  telephone: string;
  email: string;
  profession: string;
  antecedentsMedicaux: string;
  antecedentsChirurgicaux: string;
  antecedentsTraumatiques: string;
  antecedentsFamiliaux: string;
  /** Traitements en cours. */
  traitements: string;
  /** Responsable légal d'un patient mineur, facultatif. */
  responsableNom: string;
  responsablePrenom: string;
  responsableTelephone: string;
  /** Retiré de la liste courante, mais conservé. */
  archive: boolean;
}

/** Ce que l'on saisit : seuls le nom et le prénom sont obligatoires. */
export type SaisiePatient = Pick<Patient, "nom" | "prenom"> & Partial<ChampsPatient>;

export type ChampsPatient = Omit<Patient, "id" | "archive" | "ageEnMois" | "adresse" | "codePostal">;

export interface Compte {
  id: number;
  nom: string;
  /** « admin » : le titulaire du cabinet. */
  role: "admin" | "remplacant";
  actif: boolean;
}

export interface Seance {
  id: number;
  patientId: number;
  /** Le compte de la personne qui a fait la séance. */
  praticienId: number;
  praticienNom: string;
  /** AAAA-MM-JJ. */
  date: string;
  motif: string;
  compteRendu: string;
  /** Le type de consultation ; rien pour une séance saisie sans. */
  typeId: number | null;
  typeNom: string;
  /** HH:MM, ou vide. */
  heure: string;
  /** Douleur de 0 à 10 sur l'échelle visuelle analogique, ou rien. */
  evaAvant: number | null;
  evaApres: number | null;
  importante: boolean;
}

export type SaisieSeance = Pick<Seance, "date" | "motif"> &
  Partial<Pick<Seance, "compteRendu" | "typeId" | "heure" | "evaAvant" | "evaApres" | "importante">>;

export interface TypeSeance {
  id: number;
  nom: string;
  /** Tarif proposé à la facturation ; rien : le tarif par défaut. */
  tarifCentimes: number | null;
  /** Un type désactivé n'est plus proposé pour les nouvelles séances. */
  actif: boolean;
}

export type SaisieTypeSeance = Pick<TypeSeance, "nom" | "tarifCentimes">;

/** « a_creer » : premier lancement, aucun code n'existe encore. */
export type EtatAcces = "a_creer" | "verrouille" | "ouvert";

export interface EtatSauvegarde {
  configuree: boolean;
  dossier: string;
  /** Date de la dernière sauvegarde réussie, au format ISO 8601. */
  derniere: string | null;
  /** Message du dernier échec, vide si la dernière tentative a réussi. */
  echec: string;
  /** Aucune sauvegarde réussie depuis plus de 7 jours. */
  alerte: boolean;
}

export interface Praticien {
  nom: string;
  adresse: string;
  codePostal: string;
  ville: string;
  /** 14 chiffres, ou vide : il ne figure alors pas sur les factures. */
  siret: string;
  /** Numéro RPPS ou ADELI. */
  numeroProfessionnel: string;
  /** Tarif d'une séance proposé par défaut. */
  tarifCentimes: number;
}

export interface Destinataire {
  nom: string;
  adresse: string;
  codePostal: string;
  ville: string;
}

export interface ProjetFacture {
  /** Le responsable légal s'il est renseigné, sinon le patient. */
  destinataire: Destinataire;
  patient: string;
  libelle: string;
  montantCentimes: number;
}

/** Ce que l'on peut ajuster avant d'émettre. */
export type SaisieFacture = Partial<Pick<Destinataire, "adresse" | "codePostal" | "ville">> & {
  montantCentimes: number;
};

export interface Facture {
  id: number;
  /** Année et rang, par exemple « 2026-0001 ». */
  numero: string;
  /** AAAA-MM-JJ. */
  dateEmission: string;
  praticien: Omit<Praticien, "tarifCentimes">;
  destinataire: Destinataire;
  patient: string;
  libelle: string;
  montantCentimes: number;
  mentionTva: string;
  patientId: number | null;
  seanceId: number | null;
  /** Le compte de la personne qui a fait la séance. */
  praticienId: number;
  /** Le nom du remplaçant qui a fait la séance ; vide pour une séance du titulaire. */
  remplacant: string;
  /** Renseigné sur un avoir : la facture qu'il annule. */
  annule: ReferenceFacture | null;
  /** Renseigné sur une facture annulée : l'avoir correspondant. */
  annuleePar: ReferenceFacture | null;
  reglement: Reglement | null;
}

export type ModeReglement = "especes" | "cheque" | "carte" | "virement";

export interface Reglement {
  /** AAAA-MM-JJ. */
  date: string;
  mode: ModeReglement;
}

/** Les sommes reçues sur une période. */
export interface Encaissements {
  totalCentimes: number;
  parMode: Record<ModeReglement, number>;
}

export interface LigneCompta {
  id: number;
  numero: string;
  /** Date d'émission, AAAA-MM-JJ. */
  date: string;
  patient: string;
  montantCentimes: number;
  praticienId: number;
  praticienNom: string;
  reglement: Reglement | null;
}

/** Les comptes d'une période. Les factures annulées ne comptent dans aucun total. */
export interface Compta {
  totalFactureCentimes: number;
  /** Les factures émises sur la période, de la plus ancienne à la plus récente. */
  factures: LigneCompta[];
  /** Les règlements reçus sur la période, quelle que soit la date de la facture. */
  encaisse: Encaissements;
  /** Les factures de la période pas encore réglées. */
  enAttente: LigneCompta[];
  totalEnAttenteCentimes: number;
  /** Les annulations dont la facture ou l'avoir tombe dans la période. */
  annulations: Array<{ id: number; numero: string; date: string; facture: LigneCompta }>;
  parPraticien: Array<{
    praticienId: number;
    nom: string;
    nombreFactures: number;
    factureCentimes: number;
    encaisseCentimes: number;
  }>;
}

/** La facture en vigueur d'une séance. */
export interface FactureDeSeance extends ReferenceFacture {
  seanceId: number;
}

export interface ReferenceFacture {
  id: number;
  numero: string;
}

export interface VerificationNumerotation {
  /** Date de la sauvegarde restaurée, au format ISO 8601. */
  dateSauvegarde: string;
  annee: number;
  /** Premier rang libre d'après les factures restaurées. */
  rangPropose: number;
}
