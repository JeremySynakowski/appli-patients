import type { Reglages } from "./reglages";
import type { Praticien } from "./types";

const vide: Praticien = {
  nom: "",
  adresse: "",
  codePostal: "",
  ville: "",
  siret: "",
  numeroProfessionnel: "",
  tarifCentimes: 0,
};

/** Lève une erreur nommant le premier champ resté vide. */
export function exigerChamps(valeurs: Array<[string, string]>): void {
  for (const [valeur, libelle] of valeurs) {
    if (!valeur) throw new Error(`Renseignez ${libelle}.`);
  }
}

export function verifierMontant(centimes: number): void {
  if (!Number.isInteger(centimes) || centimes <= 0) {
    throw new Error("Le montant doit être supérieur à zéro.");
  }
}

export function gestionPraticien(reglages: Reglages) {
  return {
    /** Les informations professionnelles ; champs vides tant qu'elles ne sont pas saisies. */
    lirePraticien(): Praticien {
      const enregistre = reglages.lire("praticien");
      return enregistre ? (JSON.parse(enregistre) as Praticien) : { ...vide };
    },

    enregistrerPraticien(saisie: Praticien): void {
      const praticien: Praticien = {
        nom: saisie.nom.trim(),
        adresse: saisie.adresse.trim(),
        codePostal: saisie.codePostal.trim(),
        ville: saisie.ville.trim(),
        siret: saisie.siret.replace(/\s/g, ""),
        numeroProfessionnel: saisie.numeroProfessionnel.trim(),
        tarifCentimes: saisie.tarifCentimes,
      };
      exigerChamps([
        [praticien.nom, "le nom"],
        [praticien.adresse, "l'adresse"],
        [praticien.codePostal, "le code postal"],
        [praticien.ville, "la ville"],
      ]);
      // Facultatif, mais complet s'il est saisi.
      if (praticien.siret && !/^\d{14}$/.test(praticien.siret)) {
        throw new Error("Le SIRET doit comporter 14 chiffres.");
      }
      exigerChamps([[praticien.numeroProfessionnel, "le numéro professionnel"]]);
      verifierMontant(praticien.tarifCentimes);
      reglages.ecrire("praticien", JSON.stringify(praticien));
    },
  };
}
