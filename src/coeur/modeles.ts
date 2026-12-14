import { dateLongue } from "./dates";
import type { Champ, Patient, ValeursChamps } from "./types";

/** Ce qui reste à compléter à la main quand une valeur manque. */
export const zoneACompleter = "[…]";

const reperes = /\{([^{}]+)\}/g;
const fixes = ["patient", "age", "date", "antecedents", "traitements"] as const;
const prefixeChamp = "champ:";

/** Refuse un repère inconnu : une faute de frappe ne doit pas finir dans un compte rendu. */
export function verifierModele(modele: string): void {
  for (const [, repere] of modele.matchAll(reperes)) {
    const nom = repere!.trim();
    const connu = (fixes as readonly string[]).includes(nom) || (nom.startsWith(prefixeChamp) && nom.length > prefixeChamp.length);
    if (!connu) {
      throw new Error(
        `Le modèle contient « {${repere}} », qui n'existe pas. Repères possibles : ${fixes.map((f) => `{${f}}`).join(", ")} et {champ:Libellé}.`,
      );
    }
  }
}

function formaterAge(mois: number): string {
  return mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
}

function formaterValeur({ nature }: Champ, valeur: string): string {
  if (nature === "case") return "Oui";
  if (nature === "date") return dateLongue.format(new Date(`${valeur}T00:00:00Z`));
  if (nature === "nombre") return valeur.replace(".", ",");
  return valeur;
}

const sousTitres = [
  ["antecedentsMedicaux", "Antécédents médicaux"],
  ["antecedentsChirurgicaux", "Antécédents chirurgicaux"],
  ["antecedentsTraumatiques", "Antécédents traumatiques"],
  ["antecedentsFamiliaux", "Antécédents familiaux"],
] as const;

/**
 * Le modèle, avec ses repères remplacés par ce que l'on sait du patient et de la séance.
 * Ce qui manque devient une zone à compléter.
 */
export function remplirModele(
  modele: string,
  patient: Patient,
  date: string,
  champsDuType: Champ[],
  valeurs: ValeursChamps,
): string {
  const plein = (texte: string) => (texte.trim() ? texte.trim() : zoneACompleter);
  return modele.replace(reperes, (tel, repere: string) => {
    const nom = repere.trim();
    if (nom === "patient") return `${patient.prenom} ${patient.nom}`;
    if (nom === "age") return patient.ageEnMois === null ? zoneACompleter : formaterAge(patient.ageEnMois);
    if (nom === "date") return dateLongue.format(new Date(`${date}T00:00:00Z`));
    if (nom === "traitements") return plein(patient.traitements);
    if (nom === "antecedents") {
      return plein(
        sousTitres
          .filter(([cle]) => patient[cle].trim())
          .map(([cle, titre]) => `${titre} : ${patient[cle].trim()}`)
          .join("\n"),
      );
    }
    if (nom.startsWith(prefixeChamp)) {
      const libelle = nom.slice(prefixeChamp.length).trim().toLowerCase();
      const champ = champsDuType.find((c) => !c.masque && c.libelle.toLowerCase() === libelle);
      const valeur = champ ? (valeurs[champ.id] ?? "").trim() : "";
      return champ && valeur ? formaterValeur(champ, valeur) : zoneACompleter;
    }
    return tel;
  });
}
