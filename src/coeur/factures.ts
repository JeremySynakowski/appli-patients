import type { DatabaseSync } from "node:sqlite";
import { jour } from "./dates";
import { exigerChamps, verifierMontant } from "./praticien";
import type { Reglages } from "./reglages";
import type {
  Facture,
  Patient,
  Praticien,
  ProjetFacture,
  SaisieFacture,
  Seance,
  VerificationNumerotation,
} from "./types";

const mentionTva = "TVA non applicable, article 261-4-1° du CGI";
const dateLongue = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });

const selection = `SELECT id, numero, date_emission AS dateEmission, praticien, destinataire,
  patient, libelle, montant_centimes AS montantCentimes, mention_tva AS mentionTva,
  patient_id AS patientId, seance_id AS seanceId FROM facture`;

function depuisLigne(ligne: Record<string, unknown>): Facture {
  return {
    ...(ligne as unknown as Facture),
    praticien: JSON.parse(String(ligne.praticien)),
    destinataire: JSON.parse(String(ligne.destinataire)),
  };
}

interface Dependances {
  lirePraticien(): Praticien;
  lirePatient(id: number): Patient;
  lireSeance(id: number): Seance;
  completerAdresse(patientId: number, adresse: Pick<Patient, "adresse" | "codePostal" | "ville">): void;
}

export function gestionFactures(
  base: DatabaseSync,
  reglages: Reglages,
  horloge: () => Date,
  dependances: Dependances,
) {
  const anneeEnCours = () => Number(jour(horloge()).slice(0, 4));
  /** Ce que porterait la facture d'une séance pas encore facturée. */
  function preparerFacture(seanceId: number): ProjetFacture {
    const seance = dependances.lireSeance(seanceId);
    if (base.prepare("SELECT 1 FROM facture WHERE seance_id = ?").get(seanceId)) {
      throw new Error("Cette séance a déjà été facturée.");
    }
    const patient = dependances.lirePatient(seance.patientId);
    const nomPatient = `${patient.prenom} ${patient.nom}`;
    const responsable = `${patient.responsablePrenom} ${patient.responsableNom}`.trim();
    return {
      destinataire: {
        nom: responsable || nomPatient,
        adresse: patient.adresse,
        codePostal: patient.codePostal,
        ville: patient.ville,
      },
      patient: nomPatient,
      // Jamais le motif ni le compte rendu : aucune information médicale sur une facture.
      libelle: `Séance d'ostéopathie du ${dateLongue.format(new Date(`${seance.date}T00:00:00Z`))}`,
      montantCentimes: dependances.lirePraticien().tarifCentimes,
    };
  }

  function lireFacture(id: number): Facture {
    const ligne = base.prepare(`${selection} WHERE id = ?`).get(id);
    if (!ligne) throw new Error("Facture introuvable.");
    return depuisLigne(ligne);
  }

  /** Le plus grand rang de l'année plus un, ou celui fixé après une restauration s'il est plus loin. */
  function rangSuivant(annee: number): number {
    const ligne = base.prepare("SELECT MAX(rang) AS dernier FROM facture WHERE annee = ?").get(annee);
    return Math.max(Number(ligne?.dernier ?? 0) + 1, Number(reglages.lire(`prochain_rang_${annee}`) ?? 1));
  }

  /** Non nul après une restauration, tant que le prochain numéro n'est pas confirmé. */
  function verificationNumerotation(): VerificationNumerotation | null {
    const dateSauvegarde = reglages.lire("restauration_a_verifier");
    if (!dateSauvegarde) return null;
    const annee = anneeEnCours();
    return { dateSauvegarde, annee, rangPropose: rangSuivant(annee) };
  }

  return {
    preparerFacture,
    lireFacture,
    verificationNumerotation,

    /** Des factures émises après la sauvegarde ont pu être remises : reprendre après elles. */
    confirmerNumerotation(prochainRang: number): void {
      const verification = verificationNumerotation();
      if (!verification) throw new Error("Le prochain numéro ne se modifie qu'après une restauration.");
      if (!Number.isInteger(prochainRang) || prochainRang < verification.rangPropose) {
        throw new Error(`Le prochain numéro doit être au moins égal à ${verification.rangPropose}.`);
      }
      reglages.ecrire(`prochain_rang_${verification.annee}`, String(prochainRang));
      reglages.ecrire("restauration_a_verifier", "");
    },

    /** Les factures, de la plus récente à la plus ancienne. */
    listerFactures(patientId?: number): Facture[] {
      const filtre = patientId === undefined ? "" : "WHERE patient_id = ?";
      return base
        .prepare(`${selection} ${filtre} ORDER BY annee DESC, rang DESC`)
        .all(...(patientId === undefined ? [] : [patientId]))
        .map(depuisLigne);
    },

    /** Émet la facture. Elle ne pourra plus être modifiée : aucune opération ne le permet. */
    emettreFacture(seanceId: number, saisie: SaisieFacture): Facture {
      if (verificationNumerotation()) {
        throw new Error("Confirmez d'abord le prochain numéro de facture, à la suite de la restauration.");
      }
      const { tarifCentimes: _, ...praticien } = dependances.lirePraticien();
      if (!praticien.nom) {
        throw new Error("Renseignez d'abord vos informations professionnelles dans les réglages.");
      }
      const adresse = {
        adresse: saisie.adresse.trim(),
        codePostal: saisie.codePostal.trim(),
        ville: saisie.ville.trim(),
      };
      verifierMontant(saisie.montantCentimes);
      exigerChamps([
        [adresse.adresse, "l'adresse"],
        [adresse.codePostal, "le code postal"],
        [adresse.ville, "la ville"],
      ]);
      const aujourdhui = jour(horloge());
      const annee = Number(aujourdhui.slice(0, 4));

      // Numéro et facture sont écrits ensemble : jamais de numéro perdu.
      base.exec("BEGIN IMMEDIATE");
      try {
        const projet = preparerFacture(seanceId);
        const { patientId } = dependances.lireSeance(seanceId);
        const rang = rangSuivant(annee);
        const { lastInsertRowid } = base
          .prepare(
            `INSERT INTO facture (annee, rang, numero, date_emission, praticien, destinataire,
              patient, libelle, montant_centimes, mention_tva, patient_id, seance_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            annee,
            rang,
            `${annee}-${String(rang).padStart(4, "0")}`,
            aujourdhui,
            JSON.stringify(praticien),
            JSON.stringify({ nom: projet.destinataire.nom, ...adresse }),
            projet.patient,
            projet.libelle,
            saisie.montantCentimes,
            mentionTva,
            patientId,
            seanceId,
          );
        dependances.completerAdresse(patientId, adresse);
        base.exec("COMMIT");
        return lireFacture(Number(lastInsertRowid));
      } catch (erreur) {
        if (base.isTransaction) base.exec("ROLLBACK");
        throw erreur;
      }
    },
  };
}
