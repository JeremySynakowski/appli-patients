import type { DatabaseSync } from "node:sqlite";
import { dateLongue, jour } from "./dates";
import { estFacturee } from "./enVigueur";
import { verifierMontant } from "./praticien";
import type { Reglages } from "./reglages";
import { ecrireReglement, verifierReglement } from "./reglements";
import type {
  Compte,
  Facture,
  FactureDeSeance,
  ModeReglement,
  Patient,
  Praticien,
  ProjetFacture,
  SaisieFacture,
  Seance,
  TypeSeance,
  VerificationNumerotation,
} from "./types";

const mentionTva = "TVA non applicable, article 261-4-1° du CGI";

const selection = `SELECT f.id, f.numero, f.date_emission AS dateEmission, f.praticien, f.destinataire,
  f.patient, f.libelle, f.montant_centimes AS montantCentimes, f.mention_tva AS mentionTva,
  f.patient_id AS patientId, f.seance_id AS seanceId, f.praticien_id AS praticienId,
  f.remplacant,
  annulee.id AS annuleId, annulee.numero AS annuleNumero,
  avoir.id AS avoirId, avoir.numero AS avoirNumero,
  reglement.date AS reglementDate, reglement.mode AS reglementMode
  FROM facture f
  LEFT JOIN reglement ON reglement.facture_id = f.id
  LEFT JOIN facture annulee ON annulee.id = f.annule_id
  LEFT JOIN facture avoir ON avoir.annule_id = f.id`;

const reference = (id: unknown, numero: unknown) =>
  id === null ? null : { id: Number(id), numero: String(numero) };

function depuisLigne(ligne: Record<string, unknown>): Facture {
  const { annuleId, annuleNumero, avoirId, avoirNumero, reglementDate, reglementMode, ...facture } = ligne;
  return {
    ...(facture as unknown as Facture),
    praticien: JSON.parse(String(ligne.praticien)),
    destinataire: JSON.parse(String(ligne.destinataire)),
    annule: reference(annuleId, annuleNumero),
    annuleePar: reference(avoirId, avoirNumero),
    reglement:
      reglementDate === null ? null : { date: String(reglementDate), mode: reglementMode as ModeReglement },
  };
}

/** Tout ce qui est écrit sur une facture, hors son numéro et sa date. */
type Contenu = Pick<
  Facture,
  | "praticien"
  | "destinataire"
  | "patient"
  | "libelle"
  | "montantCentimes"
  | "mentionTva"
  | "patientId"
  | "seanceId"
  | "praticienId"
  | "remplacant"
> & { annuleId: number | null };

interface Dependances {
  lirePraticien(): Praticien;
  lirePatient(id: number): Patient;
  lireSeance(id: number): Seance;
  lireType(id: number): TypeSeance;
  lireCompte(id: number): Compte;
  compteConnecte(): Compte;
  parentsDe(patientId: number): number[];
}

export function gestionFactures(
  base: DatabaseSync,
  reglages: Reglages,
  horloge: () => Date,
  dependances: Dependances,
) {
  const anneeEnCours = () => Number(jour(horloge()).slice(0, 4));
  /** Le titulaire voit tout ; un remplaçant seulement ce qui vient de ses séances. */
  function aLeDroit(praticienId: number): boolean {
    const compte = dependances.compteConnecte();
    return compte.role === "admin" || compte.id === praticienId;
  }

  /** Ce que porterait la facture d'une séance pas encore facturée. */
  function preparerFacture(seanceId: number): ProjetFacture {
    const seance = dependances.lireSeance(seanceId);
    if (!aLeDroit(seance.praticienId)) throw new Error("Un remplaçant ne facture que ses propres séances.");
    if (estFacturee(base, seanceId)) {
      throw new Error("Cette séance a déjà été facturée.");
    }
    const patient = dependances.lirePatient(seance.patientId);
    const nomPatient = `${patient.prenom} ${patient.nom}`;
    const responsable = `${patient.responsablePrenom} ${patient.responsableNom}`.trim();
    const parents = dependances.parentsDe(patient.id).map((id) => {
      const parent = dependances.lirePatient(id);
      return {
        patientId: id,
        nom: `${parent.prenom} ${parent.nom}`,
        adresse: parent.adresse,
        codePostal: parent.codePostal,
        ville: parent.ville,
      };
    });
    const tarifDuType = seance.typeId === null ? null : dependances.lireType(seance.typeId).tarifCentimes;
    return {
      destinataire: {
        nom: responsable || nomPatient,
        adresse: patient.adresse,
        codePostal: patient.codePostal,
        ville: patient.ville,
      },
      parents,
      patient: nomPatient,
      // Jamais le motif, le type ni le compte rendu : aucune information médicale sur une facture.
      libelle: `Séance d'ostéopathie du ${dateLongue.format(new Date(`${seance.date}T00:00:00Z`))}`,
      montantCentimes: tarifDuType ?? dependances.lirePraticien().tarifCentimes,
    };
  }

  function lireFacture(id: number): Facture {
    const ligne = base.prepare(`${selection} WHERE f.id = ?`).get(id);
    if (!ligne) throw new Error("Facture introuvable.");
    const facture = depuisLigne(ligne);
    if (!aLeDroit(facture.praticienId)) {
      throw new Error("Un remplaçant ne voit que les factures de ses propres séances.");
    }
    return facture;
  }

  /** Le plus grand rang de l'année plus un, ou celui fixé après une restauration s'il est plus loin. */
  function rangSuivant(annee: number): number {
    const ligne = base.prepare("SELECT MAX(rang) AS dernier FROM facture WHERE annee = ?").get(annee);
    return Math.max(Number(ligne?.dernier ?? 0) + 1, Number(reglages.lire(`prochain_rang_${annee}`) ?? 1));
  }

  function exigerNumerotationConfirmee(): void {
    if (verificationNumerotation()) {
      throw new Error("Confirmez d'abord le prochain numéro de facture, à la suite de la restauration.");
    }
  }

  /**
   * Attribue le numéro suivant et écrit le document. Tout se passe dans une même
   * transaction : jamais de numéro perdu.
   */
  function numeroter(preparer: () => Contenu, apres?: (factureId: number) => void): Facture {
    const aujourdhui = jour(horloge());
    const annee = Number(aujourdhui.slice(0, 4));
    base.exec("BEGIN IMMEDIATE");
    try {
      const contenu = preparer();
      const rang = rangSuivant(annee);
      const { lastInsertRowid } = base
        .prepare(
          `INSERT INTO facture (annee, rang, numero, date_emission, praticien, destinataire,
            patient, libelle, montant_centimes, mention_tva, patient_id, seance_id, annule_id, praticien_id,
            remplacant)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          annee,
          rang,
          `${annee}-${String(rang).padStart(4, "0")}`,
          aujourdhui,
          JSON.stringify(contenu.praticien),
          JSON.stringify(contenu.destinataire),
          contenu.patient,
          contenu.libelle,
          contenu.montantCentimes,
          contenu.mentionTva,
          contenu.patientId,
          contenu.seanceId,
          contenu.annuleId,
          contenu.praticienId,
          contenu.remplacant,
        );
      // Dans la même transaction : si cela échoue, la facture et son numéro ne sont pas écrits.
      apres?.(Number(lastInsertRowid));
      base.exec("COMMIT");
      return lireFacture(Number(lastInsertRowid));
    } catch (erreur) {
      if (base.isTransaction) base.exec("ROLLBACK");
      throw erreur;
    }
  }

  function emettre(seanceId: number, saisie: SaisieFacture, apres?: (factureId: number) => void): Facture {
    exigerNumerotationConfirmee();
    const { tarifCentimes: _, ...praticien } = dependances.lirePraticien();
    if (!praticien.nom) {
      throw new Error("Renseignez d'abord vos informations professionnelles dans la configuration.");
    }
    verifierMontant(saisie.montantCentimes);
    // Facultative : sur une note d'honoraires à un particulier, son nom suffit.
    const adresse = {
      adresse: (saisie.adresse ?? "").trim(),
      codePostal: (saisie.codePostal ?? "").trim(),
      ville: (saisie.ville ?? "").trim(),
    };
    return numeroter(() => {
      const projet = preparerFacture(seanceId);
      const { patientId, praticienId } = dependances.lireSeance(seanceId);
      const auteur = dependances.lireCompte(praticienId);
      let nomDestinataire = projet.destinataire.nom;
      if (saisie.destinataireId !== undefined) {
        const parent = projet.parents.find((p) => p.patientId === saisie.destinataireId);
        if (!parent) throw new Error("Cette personne n'est pas un parent lié à ce patient.");
        nomDestinataire = parent.nom;
      }
      return {
        praticien,
        destinataire: { nom: nomDestinataire, ...adresse },
        patient: projet.patient,
        libelle: projet.libelle,
        montantCentimes: saisie.montantCentimes,
        mentionTva,
        patientId,
        praticienId,
        remplacant: auteur.role === "remplacant" ? auteur.nom : "",
        seanceId,
        annuleId: null,
      };
    }, apres);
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
      const filtre = patientId === undefined ? "" : "WHERE f.patient_id = ?";
      return base
        .prepare(`${selection} ${filtre} ORDER BY f.annee DESC, f.rang DESC`)
        .all(...(patientId === undefined ? [] : [patientId]))
        .map(depuisLigne);
    },

    /** Pour l'historique d'un patient : les séances déjà facturées, parmi celles qu'on peut facturer. */
    facturesDesSeances(patientId: number): FactureDeSeance[] {
      const lignes = base
        .prepare(`${selection} WHERE f.patient_id = ? ORDER BY f.annee DESC, f.rang DESC`)
        .all(patientId)
        .map(depuisLigne);
      return lignes
        .filter((f) => f.seanceId !== null && !f.annule && !f.annuleePar && aLeDroit(f.praticienId))
        .map((f) => ({ id: f.id, numero: f.numero, seanceId: f.seanceId! }));
    },

    /** Émet la facture. Elle ne pourra plus être modifiée, seulement annulée par un avoir. */
    emettreFacture(seanceId: number, saisie: SaisieFacture): Facture {
      // Réglée le jour même : l'émission et le règlement passent ensemble, ou pas du tout.
      if (!saisie.reglement) return emettre(seanceId, saisie);
      const reglement = { date: jour(horloge()), mode: saisie.reglement };
      verifierReglement(reglement, horloge);
      return emettre(seanceId, saisie, (id) => ecrireReglement(base, id, reglement));
    },

    /**
     * Émet la facture au tarif proposé et note son règlement du jour, en une seule transaction :
     * les mêmes règles que `emettreFacture` puis `enregistrerReglement`, ou rien.
     */
    facturerEtEncaisser(seanceId: number, mode: ModeReglement): Facture {
      const projet = preparerFacture(seanceId);
      const reglement = { date: jour(horloge()), mode };
      verifierReglement(reglement, horloge);
      return emettre(
        seanceId,
        { montantCentimes: projet.montantCentimes, ...projet.destinataire },
        (id) => ecrireReglement(base, id, reglement),
      );
    },

    /** Annule une facture par un avoir du montant opposé. La facture elle-même ne change pas. */
    annulerFacture(id: number): Facture {
      exigerNumerotationConfirmee();
      return numeroter(() => {
        const facture = lireFacture(id);
        if (facture.annule) throw new Error("Une annulation ne peut pas être annulée.");
        if (facture.annuleePar) throw new Error("Cette facture a déjà été annulée.");
        return {
          ...facture,
          libelle: `Annulation de la facture ${facture.numero} : ${facture.libelle}`,
          montantCentimes: -facture.montantCentimes,
          annuleId: facture.id,
        };
      });
    },
  };
}
