import type { DatabaseSync } from "node:sqlite";
import { estUneDate, jour } from "./dates";
import { simplifier } from "./texte";
import type { Patient, SaisiePatient } from "./types";

/** Champ de la fiche → colonne de la base. */
const colonnes = {
  nom: "nom",
  prenom: "prenom",
  dateNaissance: "date_naissance",
  adresse: "adresse",
  codePostal: "code_postal",
  ville: "ville",
  telephone: "telephone",
  email: "email",
  profession: "profession",
  antecedents: "antecedents",
  responsableNom: "responsable_nom",
  responsablePrenom: "responsable_prenom",
  responsableTelephone: "responsable_telephone",
} as const;

const champs = Object.keys(colonnes) as Array<keyof typeof colonnes>;
const selection = `SELECT id, ${champs.map((c) => `${colonnes[c]} AS ${c}`).join(", ")} FROM patient`;
const alphabetique = new Intl.Collator("fr");

export function gestionPatients(base: DatabaseSync, horloge: () => Date) {
  function normaliser(saisie: SaisiePatient): Omit<Patient, "id"> {
    const fiche = Object.fromEntries(champs.map((c) => [c, (saisie[c] ?? "").trim()])) as Omit<Patient, "id">;
    if (!fiche.nom) throw new Error("Le nom est obligatoire.");
    if (!fiche.prenom) throw new Error("Le prénom est obligatoire.");
    if (fiche.dateNaissance) {
      if (!estUneDate(fiche.dateNaissance)) throw new Error("La date de naissance n'est pas valide.");
      if (fiche.dateNaissance > jour(horloge())) throw new Error("La date de naissance est dans le futur.");
    }
    return fiche;
  }

  function tous(): Patient[] {
    const patients = base.prepare(selection).all() as unknown as Patient[];
    return patients
      .map((p) => ({ ...p }))
      .sort((a, b) => alphabetique.compare(a.nom, b.nom) || alphabetique.compare(a.prenom, b.prenom));
  }

  function lirePatient(id: number): Patient {
    const patient = base.prepare(`${selection} WHERE id = ?`).get(id) as unknown as Patient | undefined;
    if (!patient) throw new Error("Patient introuvable.");
    return { ...patient };
  }

  return {
    lirePatient,

    /** Tous les patients, ou ceux dont le nom ou le prénom contient chaque mot cherché. */
    listerPatients(recherche = ""): Patient[] {
      const mots = simplifier(recherche).split(/\s+/);
      return tous().filter((p) => {
        const identite = simplifier(`${p.prenom} ${p.nom}`);
        return mots.every((mot) => identite.includes(mot));
      });
    },

    creerPatient(saisie: SaisiePatient): Patient {
      const fiche = normaliser(saisie);
      const { lastInsertRowid } = base
        .prepare(
          `INSERT INTO patient (${champs.map((c) => colonnes[c]).join(", ")}) VALUES (${champs.map(() => "?").join(", ")})`,
        )
        .run(...champs.map((c) => fiche[c]));
      return lirePatient(Number(lastInsertRowid));
    },

    modifierPatient(id: number, saisie: SaisiePatient): Patient {
      lirePatient(id);
      const fiche = normaliser(saisie);
      base
        .prepare(`UPDATE patient SET ${champs.map((c) => `${colonnes[c]} = ?`).join(", ")} WHERE id = ?`)
        .run(...champs.map((c) => fiche[c]), id);
      return lirePatient(id);
    },

    /** Ajoute une adresse à une fiche qui n'en a aucune. */
    completerAdresse(id: number, { adresse, codePostal, ville }: Pick<Patient, "adresse" | "codePostal" | "ville">): void {
      base
        .prepare(
          "UPDATE patient SET adresse = ?, code_postal = ?, ville = ? WHERE id = ? AND adresse = '' AND code_postal = '' AND ville = ''",
        )
        .run(adresse, codePostal, ville, id);
    },

    /** Les autres fiches de même nom, prénom et date de naissance. */
    chercherDoublons(saisie: SaisiePatient, saufId?: number): Patient[] {
      const identite = (p: SaisiePatient) =>
        [simplifier(p.nom), simplifier(p.prenom), p.dateNaissance ?? ""].join("|");
      const recherchee = identite(saisie);
      return tous().filter((p) => p.id !== saufId && identite(p) === recherchee);
    },
  };
}
