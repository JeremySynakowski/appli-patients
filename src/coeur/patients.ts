import type { DatabaseSync } from "node:sqlite";
import type { Champs } from "./champs";
import { estUneDate, jour } from "./dates";
import { simplifier } from "./texte";
import type { ChampsPatient, Patient, SaisiePatient } from "./types";

/** Champ saisi → colonne de la base. */
const colonnes = {
  nom: "nom",
  nomNaissance: "nom_naissance",
  prenom: "prenom",
  dateNaissance: "date_naissance",
  sexe: "sexe",
  ville: "ville",
  telephone: "telephone",
  email: "email",
  profession: "profession",
  antecedentsMedicaux: "antecedents_medicaux",
  antecedentsChirurgicaux: "antecedents_chirurgicaux",
  antecedentsTraumatiques: "antecedents_traumatiques",
  antecedentsFamiliaux: "antecedents_familiaux",
  traitements: "traitements",
  responsableNom: "responsable_nom",
  responsablePrenom: "responsable_prenom",
  responsableTelephone: "responsable_telephone",
} as const;

const champs = Object.keys(colonnes) as Array<keyof typeof colonnes>;
const selection = `SELECT id, archive, adresse, code_postal AS codePostal,
  ${champs.map((c) => `${colonnes[c]} AS ${c}`).join(", ")} FROM patient`;
const alphabetique = new Intl.Collator("fr");

/** Les mois révolus entre deux jours AAAA-MM-JJ. */
function moisRevolus(du: string, au: string): number {
  const [a1, m1, j1] = du.split("-").map(Number);
  const [a2, m2, j2] = au.split("-").map(Number);
  return (a2! - a1!) * 12 + (m2! - m1!) - (j2! < j1! ? 1 : 0);
}

export function gestionPatients(base: DatabaseSync, horloge: () => Date, personnalises: Champs) {
  function depuisLigne(ligne: Record<string, unknown>): Patient {
    const dateNaissance = String(ligne.dateNaissance);
    return {
      ...(ligne as unknown as Patient),
      ageEnMois: dateNaissance ? moisRevolus(dateNaissance, jour(horloge())) : null,
      archive: ligne.archive === 1,
      personnalises: personnalises.lireValeurs("patient", Number(ligne.id)),
    };
  }

  function normaliser(saisie: SaisiePatient): ChampsPatient {
    const fiche = Object.fromEntries(champs.map((c) => [c, (saisie[c] ?? "").trim()])) as ChampsPatient;
    if (!fiche.nom) throw new Error("Le nom est obligatoire.");
    if (!fiche.prenom) throw new Error("Le prénom est obligatoire.");
    if (!["", "F", "M"].includes(fiche.sexe)) throw new Error("Le sexe n'est pas valide.");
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
      const id = personnalises.enregistrer("patient", null, saisie.personnalises ?? {}, {}, () => {
        const { lastInsertRowid } = base
          .prepare(
            `INSERT INTO patient (adresse, code_postal, ${champs.map((c) => colonnes[c]).join(", ")})
             VALUES ('', '', ${champs.map(() => "?").join(", ")})`,
          )
          .run(...champs.map((c) => fiche[c]));
        return Number(lastInsertRowid);
      });
      return lirePatient(id);
    },

    modifierPatient(id: number, saisie: SaisiePatient): Patient {
      const { personnalises: actuelles } = lirePatient(id);
      const fiche = normaliser(saisie);
      personnalises.enregistrer("patient", null, saisie.personnalises ?? {}, actuelles, () => {
        base
          .prepare(`UPDATE patient SET ${champs.map((c) => `${colonnes[c]} = ?`).join(", ")} WHERE id = ?`)
          .run(...champs.map((c) => fiche[c]), id);
        return id;
      });
      return lirePatient(id);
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
