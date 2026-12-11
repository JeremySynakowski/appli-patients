import type { DatabaseSync } from "node:sqlite";
import { estUneDate, jour } from "./dates";
import { simplifier } from "./texte";
import type { ChampsPatient, Patient, SaisiePatient } from "./types";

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
const selection = `SELECT id, archive, ${champs.map((c) => `${colonnes[c]} AS ${c}`).join(", ")} FROM patient`;
const alphabetique = new Intl.Collator("fr");

const depuisLigne = (ligne: Record<string, unknown>) =>
  ({ ...ligne, archive: ligne.archive === 1 }) as unknown as Patient;

export function gestionPatients(base: DatabaseSync, horloge: () => Date) {
  function normaliser(saisie: SaisiePatient): ChampsPatient {
    const fiche = Object.fromEntries(champs.map((c) => [c, (saisie[c] ?? "").trim()])) as ChampsPatient;
    if (!fiche.nom) throw new Error("Le nom est obligatoire.");
    if (!fiche.prenom) throw new Error("Le prénom est obligatoire.");
    if (fiche.dateNaissance) {
      if (!estUneDate(fiche.dateNaissance)) throw new Error("La date de naissance n'est pas valide.");
      if (fiche.dateNaissance > jour(horloge())) throw new Error("La date de naissance est dans le futur.");
    }
    return fiche;
  }

  function tous(): Patient[] {
    return base
      .prepare(selection)
      .all()
      .map(depuisLigne)
      .sort((a, b) => alphabetique.compare(a.nom, b.nom) || alphabetique.compare(a.prenom, b.prenom));
  }

  function lirePatient(id: number): Patient {
    const ligne = base.prepare(`${selection} WHERE id = ?`).get(id);
    if (!ligne) throw new Error("Patient introuvable.");
    return depuisLigne(ligne);
  }

  /** Parmi les patients archivés ou non, ceux dont le nom ou le prénom contient chaque mot cherché. */
  function chercher(archive: boolean, recherche: string): Patient[] {
    const mots = simplifier(recherche).split(/\s+/);
    return tous().filter((p) => {
      const identite = simplifier(`${p.prenom} ${p.nom}`);
      return p.archive === archive && mots.every((mot) => identite.includes(mot));
    });
  }

  function archiver(id: number, archive: boolean): void {
    lirePatient(id);
    base.prepare("UPDATE patient SET archive = ? WHERE id = ?").run(archive ? 1 : 0, id);
  }

  return {
    lirePatient,

    listerPatients: (recherche = ""): Patient[] => chercher(false, recherche),
    listerPatientsArchives: (recherche = ""): Patient[] => chercher(true, recherche),
    archiverPatient: (id: number): void => archiver(id, true),
    reactiverPatient: (id: number): void => archiver(id, false),

    /**
     * Efface pour de bon la fiche et les séances. Les factures émises restent :
     * elles portent leur propre copie de tout. La confirmation est le nom du patient.
     */
    supprimerPatient(id: number, confirmation: string): void {
      const { nom } = lirePatient(id);
      if (simplifier(confirmation.trim()) !== simplifier(nom)) {
        throw new Error(`Pour supprimer définitivement ce patient, saisissez son nom : ${nom}`);
      }
      // Les données effacées sont réécrites dans le fichier, pas seulement oubliées.
      base.exec("PRAGMA secure_delete = ON");
      base.exec("BEGIN IMMEDIATE");
      try {
        base.prepare("DELETE FROM seance WHERE patient_id = ?").run(id);
        base.prepare("DELETE FROM patient WHERE id = ?").run(id);
        base.exec("COMMIT");
      } catch (erreur) {
        if (base.isTransaction) base.exec("ROLLBACK");
        throw erreur;
      }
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
