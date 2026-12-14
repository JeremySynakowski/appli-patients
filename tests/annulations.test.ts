import { expect, test } from "vitest";
import { empreinte } from "../src/coeur/codes";
import { migrations } from "../src/coeur/migrations";
import { coeurAncien, coeurNeuf, coeurSansCode } from "./aide";

const adresse = { adresse: "3 rue des Lilas", codePostal: "69002", ville: "Lyon" };
const praticien = {
  nom: "Dominique Exemple",
  ...adresse,
  siret: "12345678900012",
  numeroProfessionnel: "RPPS 10000000000",
  tarifCentimes: 6000,
};

function cabinet() {
  const coeur = coeurNeuf("2026-12-11T09:00:00Z");
  coeur.enregistrerPraticien(praticien);
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const { id: seanceId } = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi" });
  const facturer = (montantCentimes = 6000) => coeur.emettreFacture(seanceId, { reglement: "carte", montantCentimes, ...adresse });
  return { coeur, patientId, seanceId, facturer };
}

test("annuler une facture ne crée aucun document : elle porte seulement sa date d'annulation", () => {
  const { coeur, facturer } = cabinet();
  const facture = facturer();

  const annulee = coeur.annulerFacture(facture.id);

  expect(annulee).toEqual({ ...facture, annuleeLe: "2026-12-11" });
  expect(coeur.lireFacture(facture.id).annuleeLe).toBe("2026-12-11");
});

test("une facture annulée reste listée mais sort de la comptabilité et de la liste des séances facturées", () => {
  const { coeur, patientId, facturer } = cabinet();
  coeur.annulerFacture(facturer().id);

  expect(coeur.listerFactures().map((f) => f.annuleeLe)).toEqual(["2026-12-11"]);
  expect(coeur.listerFactures(patientId)).toHaveLength(1);
  expect(coeur.facturesDesSeances(patientId)).toEqual([]);
  expect(coeur.rechercherFactures({ etat: "annulees" }).total).toBe(1);
  expect(coeur.rechercherFactures({ etat: "reglees" }).total).toBe(0);
  expect(coeur.compta("2026-12-01", "2026-12-31")).toMatchObject({ totalFactureCentimes: 0, factures: [], encaisse: { totalCentimes: 0 } });
});

test("une facture ne s'annule qu'une fois", () => {
  const { coeur, facturer } = cabinet();
  const facture = facturer();
  coeur.annulerFacture(facture.id);

  expect(() => coeur.annulerFacture(facture.id)).toThrow("Cette facture a déjà été annulée.");
  expect(() => coeur.annulerFacture(999)).toThrow("Facture introuvable.");
});

test("le numéro d'une facture annulée ne sert plus jamais", () => {
  const { coeur, facturer } = cabinet();
  const premiere = facturer();
  coeur.annulerFacture(premiere.id);

  expect(premiere.numero).toBe("2026-0001");
  expect(facturer(5000).numero).toBe("2026-0002");
});

test("après l'annulation, la séance peut être refacturée, une seule fois", () => {
  const { coeur, facturer } = cabinet();
  coeur.annulerFacture(facturer().id);

  facturer(5000);

  expect(() => facturer()).toThrow("déjà été facturée");
});

test("après l'annulation, la séance peut être supprimée ; la facture reste en base", () => {
  const { coeur, patientId, seanceId, facturer } = cabinet();
  const facture = facturer();
  coeur.annulerFacture(facture.id);

  coeur.supprimerSeance(seanceId);

  expect(coeur.listerSeances(patientId)).toEqual([]);
  expect(coeur.lireFacture(facture.id)).toMatchObject({ numero: "2026-0001", annuleeLe: "2026-12-11" });
});

test("une séance refacturée ne peut de nouveau plus être supprimée", () => {
  const { coeur, seanceId, facturer } = cabinet();
  coeur.annulerFacture(facturer().id);
  facturer();

  expect(() => coeur.supprimerSeance(seanceId)).toThrow("ne peut pas être supprimée");
});

test("l'annulation est réservée à un cœur ouvert", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("1234");

  expect(() => rouvrir().annulerFacture(1)).toThrow("Application verrouillée.");
});

test("les avoirs d'avant sont convertis : la facture est annulée, l'avoir disparaît des listes", () => {
  const vide = '{"nom":"Dominique Exemple","adresse":"","codePostal":"","ville":"","siret":"","numeroProfessionnel":""}';
  const dest = '{"nom":"Camille Durand","adresse":"","codePostal":"","ville":""}';
  const coeur = coeurAncien(
    `INSERT INTO patient (id, nom, prenom, date_naissance, adresse, code_postal, ville, telephone, email,
       profession, antecedents_medicaux, responsable_nom, responsable_prenom, responsable_telephone)
     VALUES (1, 'Durand', 'Camille', '', '', '', '', '', '', '', '', '', '', '');
     INSERT INTO utilisateur (id, nom, code_empreinte) VALUES (1, '', '${empreinte("1234")}');
     INSERT INTO seance (id, patient_id, praticien_id, date, motif, compte_rendu) VALUES (1, 1, 1, '2026-12-10', 'Suivi', '');
     INSERT INTO facture (id, annee, rang, numero, date_emission, praticien, destinataire, patient, libelle, montant_centimes,
       mention_tva, patient_id, seance_id, annule_id, praticien_id)
     VALUES (1, 2026, 1, '2026-0001', '2026-12-10', '${vide}', '${dest}', 'Camille Durand', 'Séance', 6000, '', 1, 1, NULL, 1),
            (2, 2026, 2, '2026-0002', '2026-12-11', '${vide}', '${dest}', 'Camille Durand', 'Annulation', -6000, '', 1, 1, 1, 1)`,
    migrations.findIndex((m) => m.includes("annulee_le")),
  );

  coeur.deverrouiller("1234");
  expect(coeur.listerFactures().map((f) => f.numero)).toEqual(["2026-0001"]);
  expect(() => coeur.lireFacture(2)).toThrow("Facture introuvable.");
  expect(coeur.lireFacture(1).annuleeLe).toBe("2026-12-11");
  expect(coeur.listerSeances(1)).toHaveLength(1);
});
