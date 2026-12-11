import { useEffect, useState } from "react";

const dateLongue = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

/** « 2020-05-17 » → « 17 mai 2020 ». */
export function formaterJour(jour: string): string {
  return jour ? dateLongue.format(new Date(`${jour}T00:00:00`)) : "";
}

export function formaterInstant(iso: string): string {
  return dateLongue.format(new Date(iso));
}

export function messageDe(erreur: unknown): string {
  return erreur instanceof Error ? erreur.message : String(erreur);
}

/** Charge une donnée depuis le cœur métier, et la recharge quand `cles` change. */
export function useDonnee<T>(charger: () => Promise<T>, cles: unknown[]) {
  const [donnee, setDonnee] = useState<T>();
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    // Une réponse arrivée après un nouveau chargement est ignorée.
    let perime = false;
    charger().then(
      (valeur) => {
        if (!perime) {
          setDonnee(valeur);
          setErreur("");
        }
      },
      (e) => {
        if (!perime) setErreur(messageDe(e));
      },
    );
    return () => {
      perime = true;
    };
  }, cles);

  return { donnee, erreur };
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function formaterMontant(centimes: number): string {
  return euros.format(centimes / 100);
}

/** « 55.5 » → 5550. */
export function enCentimes(saisie: string): number {
  return Math.round(Number(saisie.replace(",", ".")) * 100);
}

export const modesDeReglement = {
  especes: "Espèces",
  cheque: "Chèque",
  carte: "Carte",
  virement: "Virement",
} as const;

/** La date du jour sur ce poste, au format AAAA-MM-JJ. */
export const aujourdhui = () => new Date().toLocaleDateString("sv-SE");

export const sexes = { "": "", F: "Femme", M: "Homme" } as const;

/** Les rubriques des antécédents, dans l'ordre d'affichage. */
export const antecedents = [
  ["antecedentsMedicaux", "Antécédents médicaux"],
  ["antecedentsChirurgicaux", "Antécédents chirurgicaux"],
  ["antecedentsTraumatiques", "Antécédents traumatiques"],
  ["antecedentsFamiliaux", "Antécédents familiaux"],
  ["traitements", "Traitements en cours"],
] as const;

/** En mois jusqu'à deux ans, en années ensuite. */
export function formaterAge(mois: number): string {
  if (mois < 24) return `${mois} mois`;
  return `${Math.floor(mois / 12)} ans`;
}
