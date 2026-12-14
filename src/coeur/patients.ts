import type { DatabaseSync } from "node:sqlite";
import type { Champs } from "./champs";
import { estUneDate, jour, moisRevolus } from "./dates";
import { simplifier } from "./texte";
import type { ChampsPatient, Patient, ResumePatient, SaisiePatient, TriPatients } from "./types";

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
} as const;

const champs = Object.keys(colonnes) as Array<keyof typeof colonnes>;
const selection = `SELECT id, archive, adresse, code_postal AS codePostal,
  responsable_nom AS responsableNom, responsable_prenom AS responsablePrenom,
  responsable_telephone AS responsableTelephone,
  ${champs.map((c) => `${colonnes[c]} AS ${c}`).join(", ")} FROM patient`;
const alphabetique = new Intl.Collator("fr");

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

  /**
   * La liste des patients, archivés ou non, avec leur dernière séance, dans l'ordre demandé :
   * par nom, par dernière séance (la plus récente d'abord) ou par âge (le plus jeune d'abord).
   * Les patients sans séance, ou sans date de naissance, viennent en dernier.
   */
  function resumes(archive: boolean, recherche: string, tri: TriPatients): ResumePatient[] {
    const vues = new Map(
      base
        .prepare("SELECT patient_id, MAX(date) AS derniere, COUNT(*) AS nombre FROM seance GROUP BY patient_id")
        .all()
        .map((l) => [Number(l.patient_id), { derniere: String(l.derniere), nombre: Number(l.nombre) }]),
    );
    const lignes = chercher(archive, recherche).map((p) => ({
      id: p.id,
      nom: p.nom,
      prenom: p.prenom,
      dateNaissance: p.dateNaissance,
      ageEnMois: p.ageEnMois,
      telephone: p.telephone,
      derniereSeance: vues.get(p.id)?.derniere ?? "",
      nombreSeances: vues.get(p.id)?.nombre ?? 0,
    }));
    // `chercher` rend déjà l'ordre alphabétique : un tri stable le garde entre égaux.
    if (tri === "derniereSeance") {
      lignes.sort((a, b) => (a.derniereSeance ? 0 : 1) - (b.derniereSeance ? 0 : 1) || b.derniereSeance.localeCompare(a.derniereSeance));
    } else if (tri === "age") {
      lignes.sort((a, b) => (a.ageEnMois ?? Infinity) - (b.ageEnMois ?? Infinity));
    }
    return lignes;
  }

  function archiver(id: number, archive: boolean): void {
    lirePatient(id);
    base.prepare("UPDATE patient SET archive = ? WHERE id = ?").run(archive ? 1 : 0, id);
  }

  return {
    lirePatient,

    listerPatients: (recherche = ""): Patient[] => chercher(false, recherche),
    listerPatientsArchives: (recherche = ""): Patient[] => chercher(true, recherche),
    resumesPatients: (recherche = "", archives = false, tri: TriPatients = "nom"): ResumePatient[] => {
      if (!["nom", "derniereSeance", "age"].includes(tri)) throw new Error("Tri inconnu.");
      return resumes(archives, recherche, tri);
    },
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
            `INSERT INTO patient (adresse, code_postal, responsable_nom, responsable_prenom, responsable_telephone,
               ${champs.map((c) => colonnes[c]).join(", ")})
             VALUES ('', '', '', '', '', ${champs.map(() => "?").join(", ")})`,
          )
          .run(...champs.map((c) => fiche[c]));
        return Number(lastInsertRowid);
      });
      return lirePatient(id);
    },

    modifierPatient(id: number, saisie: SaisiePatient): Patient {
      const actuelle = lirePatient(id);
      const { personnalises: actuelles } = actuelle;
      // Un champ absent de la saisie garde sa valeur : l'écran ne propose plus les anciens antécédents en texte libre.
      const fiche = normaliser({ ...Object.fromEntries(champs.map((c) => [c, actuelle[c]])), ...saisie } as SaisiePatient);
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
