import type { Coeur } from "../coeur";

/** Les opérations du cœur métier que l'interface a le droit d'appeler. */
export const operations = [
  "accueil",
  "etatAcces",
  "creerCode",
  "deverrouiller",
  "reinitialiserCode",
  "changerCode",
  "listerPatients",
  "lirePatient",
  "creerPatient",
  "modifierPatient",
  "chercherDoublons",
  "listerSeances",
  "creerSeance",
  "modifierSeance",
  "supprimerSeance",
] as const satisfies ReadonlyArray<keyof Coeur>;

export type Operation = (typeof operations)[number];

/** Ce que l'interface voit sous `window.coeur`. */
export type PontCoeur = {
  [O in Operation]: (...args: Parameters<Coeur[O]>) => Promise<ReturnType<Coeur[O]>>;
};

export type Reponse = { ok: true; valeur: unknown } | { ok: false; message: string };
