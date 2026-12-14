export interface Accueil {
  /** Date du premier lancement, au format ISO 8601. */
  miseEnService: string;
}

/** Une ligne de la liste des patients : de quoi reconnaître le bon dossier, sans rien de médical. */
export interface ResumePatient {
  id: number;
  nom: string;
  prenom: string;
  dateNaissance: string;
  /** Âge révolu en mois, ou rien sans date de naissance. */
  ageEnMois: number | null;
  telephone: string;
  /** AAAA-MM-JJ de la dernière séance, ou vide si le patient n'en a pas. */
  derniereSeance: string;
  nombreSeances: number;
}

export type TriPatients = "nom" | "derniereSeance" | "age";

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
  /** Plus saisis (on relie désormais les fiches) : conservés pour les fiches qui en avaient. */
  responsableNom: string;
  responsablePrenom: string;
  responsableTelephone: string;
  /** Retiré de la liste courante, mais conservé. */
  archive: boolean;
  /** Les champs ajoutés par le titulaire qui ont été remplis. */
  personnalises: ValeursChamps;
}

/** Ce que l'on saisit : seuls le nom et le prénom sont obligatoires. */
export type SaisiePatient = Pick<Patient, "nom" | "prenom"> &
  Partial<ChampsPatient> & { personnalises?: ValeursChamps };

export type ChampsPatient = Omit<
  Patient,
  | "id"
  | "archive"
  | "ageEnMois"
  | "adresse"
  | "codePostal"
  | "responsableNom"
  | "responsablePrenom"
  | "responsableTelephone"
  | "personnalises"
>;

export type NatureChamp = "texte" | "texte_long" | "case" | "liste" | "nombre" | "date";

/** Un champ ajouté par le titulaire. */
export interface Champ {
  id: number;
  /** Le type de séance qui le porte ; rien : la fiche patient. */
  typeId: number | null;
  libelle: string;
  nature: NatureChamp;
  /** Les valeurs proposées par une liste de choix. */
  choix: string[];
  /** Plus affiché, mais ses valeurs sont conservées. */
  masque: boolean;
}

export type SaisieChamp = Pick<Champ, "typeId" | "libelle" | "nature"> & {
  choix?: string[];
  /** Sa place dans la fiche, à partir de 0 ; sans elle, le champ passe en dernier. */
  rang?: number;
};

/**
 * Valeurs par identifiant de champ : une case cochée vaut « oui », une date s'écrit
 * AAAA-MM-JJ, un nombre avec un point. Un champ vide n'y figure pas.
 */
export type ValeursChamps = Record<number, string>;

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
  /** Les champs de son type qui ont été remplis. */
  personnalises: ValeursChamps;
  /** Les appareils où quelque chose a été noté, dans l'ordre de la liste. */
  bilan: LigneBilan[];
}

export type SaisieSeance = Pick<Seance, "date" | "motif"> &
  Partial<
    Pick<Seance, "compteRendu" | "typeId" | "heure" | "evaAvant" | "evaApres" | "importante" | "personnalises">
  > & { bilan?: SaisieBilan };

/** Un appareil du bilan. Il se masque, il ne se supprime pas : des séances l'ont noté. */
export interface Appareil {
  id: number;
  nom: string;
  /** Plus proposé dans les nouvelles séances, mais ce qui a été noté est conservé. */
  masque: boolean;
}

export interface LigneBilan {
  appareilId: number;
  /** Rien à signaler : l'appareil a été examiné. Exclusif de la case, de la note et de l'alerte. */
  ras: boolean;
  /** Une ancienne case cochée : l'appareil est « à noter », comme avec une note ou une alerte. */
  coche: boolean;
  note: string;
  /** Un point à surveiller : il s'affiche sur la fiche du patient jusqu'à ce qu'on le lève. */
  alerte: boolean;
}

/** Seuls les appareils cités changent ; les autres gardent ce qui a été noté. */
export type SaisieBilan = Record<number, Partial<Omit<LigneBilan, "appareilId">>>;

/** Un point en alerte sur un patient, avec la séance qui l'a noté. */
export interface AlerteBilan {
  seanceId: number;
  /** AAAA-MM-JJ. */
  date: string;
  appareilId: number;
  appareil: string;
  note: string;
}

export interface TypeSeance {
  id: number;
  nom: string;
  /** Tarif proposé à la facturation ; rien : le tarif par défaut. */
  tarifCentimes: number | null;
  /** Un type désactivé n'est plus proposé pour les nouvelles séances. */
  actif: boolean;
  /** Le texte dont part le compte rendu d'une séance de ce type, avec ses {repères} ; vide : aucun. */
  modele: string;
}

/** `modele` absent : à la modification, le modèle actuel est gardé. */
export type SaisieTypeSeance = Pick<TypeSeance, "nom" | "tarifCentimes"> & { modele?: string };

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
  /** Le responsable légal d'une ancienne fiche s'il est renseigné, sinon le patient. */
  destinataire: Destinataire;
  /** Les parents liés au patient : la facture peut leur être adressée. */
  parents: Array<Destinataire & { patientId: number }>;
  patient: string;
  libelle: string;
  montantCentimes: number;
}

/** Ce que l'on peut ajuster avant d'émettre. */
export type SaisieFacture = Partial<Pick<Destinataire, "adresse" | "codePostal" | "ville">> & {
  montantCentimes: number;
  /** La fiche d'un parent lié, à qui adresser la facture ; rien : le destinataire proposé. */
  destinataireId?: number;
  /** Le mode de règlement, si la facture est réglée le jour même ; rien : en attente de règlement. */
  reglement?: ModeReglement | null;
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

/** Le nombre de séances : jamais de montant. */
export interface Frequentation {
  moisDernier: {
    annee: number;
    /** De 1 à 12. */
    mois: number;
    nombre: number;
    /** Le même mois, un an plus tôt. */
    memeMoisAnneePrecedente: number;
    /** Positif quand il y a eu plus de séances. */
    ecart: number;
  };
  /** L'année en cours, puis les années comparées, de la plus récente à la plus ancienne. */
  courbes: Array<{
    annee: number;
    /** Janvier à décembre ; rien pour les mois à venir. */
    mois: Array<number | null>;
  }>;
  /** Les années passées où il y a eu des séances : celles que l'on peut comparer. */
  anneesDisponibles: number[];
  /** Le praticien dont on voit les séances, ou rien pour tout le cabinet. */
  praticienId: number | null;
}

export type TrancheAge = "0-5 ans" | "5-20 ans" | "20-40 ans" | "40-60 ans" | "Plus de 60 ans";

/** Des nombres de patients et de séances : jamais de montant ni de nom. */
export interface Statistiques {
  /** Les patients ayant eu au moins une séance sur la période. */
  patientsVus: number;
  nombreSeances: number;
  /** Les patients vus, par âge à leur dernière séance de la période. */
  parAge: Array<{ tranche: TrancheAge | "Non renseigné"; nombre: number }>;
  parSexe: { femmes: number; hommes: number; nonRenseigne: number };
  /** Les séances, du type le plus fréquent au moins fréquent. */
  parType: Array<{ typeId: number | null; nom: string; nombre: number }>;
  praticienId: number | null;
}

/** Ce que le titulaire doit à un remplaçant pour un mois. */
export interface Retrocession {
  praticienId: number;
  nom: string;
  /** Le taux en vigueur, en pourcents. */
  tauxPourcent: number;
  /** Les séances faites dans le mois. */
  nombreSeances: number;
  /** Selon la date de règlement ; une facture annulée n'y est pas. */
  encaisseCentimes: number;
  retrocessionCentimes: number;
}

/** Un chèque ou des espèces reçus, à porter à la banque. */
export interface LigneRemise {
  factureId: number;
  numero: string;
  patient: string;
  /** La date du règlement, AAAA-MM-JJ. */
  date: string;
  mode: "cheque" | "especes";
  montantCentimes: number;
}

export interface Remise {
  id: number;
  /** AAAA-MM-JJ. */
  date: string;
  lignes: LigneRemise[];
  nombreCheques: number;
  chequesCentimes: number;
  especesCentimes: number;
  totalCentimes: number;
}

/** Un compte rendu prêt à être remis : l'en-tête du cabinet, la séance et son texte. */
export interface CompteRendu {
  cabinet: Omit<Praticien, "tarifCentimes">;
  patient: string;
  /** AAAA-MM-JJ. */
  date: string;
  typeNom: string;
  motif: string;
  texte: string;
  /** Qui a fait la séance. */
  praticienNom: string;
}

/** Un fichier (PDF ou image) joint à un patient, et facultativement à l'une de ses séances. */
export interface DocumentPatient {
  id: number;
  patientId: number;
  seanceId: number | null;
  nom: string;
  /** En octets. */
  taille: number;
  /** Instant de l'ajout, au format ISO 8601. */
  ajouteLe: string;
  /** Le compte qui l'a joint : lui et le titulaire peuvent le renommer ou le retirer. */
  praticienId: number;
  praticienNom: string;
}

/** Ce que l'autre fiche est pour celle que l'on regarde. */
export type Relation = "parent" | "enfant" | "conjoint" | "fratrie" | "recommande_par" | "a_recommande";

/** Un lien, vu depuis l'une des deux fiches. */
export interface LienPatient {
  id: number;
  autreId: number;
  autreNom: string;
  autreArchive: boolean;
  relation: Relation;
}

export type EtatAppareil = "non_examine" | "ras" | "a_noter";

/** Le dernier état connu d'un appareil chez un patient. */
export interface SyntheseAppareil {
  appareilId: number;
  appareil: string;
  masque: boolean;
  etat: EtatAppareil;
  note: string;
  alerte: boolean;
  /** La séance qui l'a noté, ou null si l'appareil n'a jamais été examiné. */
  seanceId: number | null;
  date: string | null;
}

/** Ce qui a été noté pour un appareil lors d'une séance. */
export interface PassageAppareil {
  seanceId: number;
  date: string;
  etat: Exclude<EtatAppareil, "non_examine">;
  note: string;
  alerte: boolean;
}

/** Ce que l'accueil affiche. Un remplaçant ne voit que ses propres séances et patients, et aucun chiffre d'argent. */
export interface TableauDeBord {
  /** Les séances du mois en cours et du mois précédent. */
  seancesDuMois: number;
  seancesMoisPrecedent: number;
  /** Réservés au titulaire : null pour un remplaçant. */
  encaisseDuMoisCentimes: number | null;
  facturesEnAttente: number | null;
  /** Les factures en attente les plus anciennes (cinq au plus). */
  impayes: Array<{ id: number; numero: string; patient: string; dateEmission: string; montantCentimes: number }> | null;
  /** Les patients vus le plus récemment (cinq au plus). */
  derniersPatients: Array<{ id: number; nom: string; prenom: string; derniereSeance: string }>;
  /** Le nombre d'alertes actives, et les plus récentes (cinq au plus). */
  nombreAlertes: number;
  alertes: Array<{ patientId: number; patient: string; appareil: string; note: string; date: string }>;
}
