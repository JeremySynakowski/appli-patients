export interface Accueil {
  /** Date du premier lancement, au format ISO 8601. */
  miseEnService: string;
}

export interface Patient {
  id: number;
  nom: string;
  prenom: string;
  /** AAAA-MM-JJ, ou vide. */
  dateNaissance: string;
  adresse: string;
  codePostal: string;
  ville: string;
  telephone: string;
  email: string;
  profession: string;
  antecedents: string;
  /** Responsable légal d'un patient mineur, facultatif. */
  responsableNom: string;
  responsablePrenom: string;
  responsableTelephone: string;
}

/** Ce que l'on saisit : seuls le nom et le prénom sont obligatoires. */
export type SaisiePatient = Pick<Patient, "nom" | "prenom"> & Partial<Omit<Patient, "id">>;

export interface Seance {
  id: number;
  patientId: number;
  /** AAAA-MM-JJ. */
  date: string;
  motif: string;
  compteRendu: string;
}

export type SaisieSeance = Pick<Seance, "date" | "motif"> & Partial<Pick<Seance, "compteRendu">>;

/** « a_creer » : premier lancement, aucun code n'existe encore. */
export type EtatAcces = "a_creer" | "verrouille" | "ouvert";
