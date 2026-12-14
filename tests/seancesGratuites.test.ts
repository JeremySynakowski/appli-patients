import { expect, test } from "vitest";
import { coeurNeuf, coeurSansCode } from "./aide";

const praticien = {
  nom: "Dominique Exemple",
  adresse: "1 place Fictive",
  codePostal: "69001",
  ville: "Lyon",
  siret: "",
  numeroProfessionnel: "RPPS 10000000000",
  tarifCentimes: 6000,
};

function cabinet() {
  const coeur = coeurNeuf("2026-12-14T09:00:00Z");
  coeur.enregistrerPraticien(praticien);
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const seance = (date = "2026-12-10") => coeur.creerSeance(patientId, { date, motif: "Suivi" }).id;
  return { coeur, patientId, seance };
}

test("une séance est payante par défaut", () => {
  const { coeur, patientId, seance } = cabinet();
  seance();

  expect(coeur.listerSeances(patientId)[0]).toMatchObject({ gratuite: false, motifGratuite: "" });
});

test("une séance gratuite garde son commentaire et reste dans les séances du patient", () => {
  const { coeur, patientId, seance } = cabinet();
  const id = seance();

  coeur.marquerSeanceGratuite(id, true, "  Premier rendez-vous offert ");

  expect(coeur.listerSeances(patientId)).toHaveLength(1);
  expect(coeur.listerSeances(patientId)[0]).toMatchObject({ gratuite: true, motifGratuite: "Premier rendez-vous offert" });
});

test("le commentaire est facultatif et se modifie tant que la séance est gratuite", () => {
  const { coeur, patientId, seance } = cabinet();
  const id = seance();

  coeur.marquerSeanceGratuite(id, true);
  expect(coeur.listerSeances(patientId)[0]).toMatchObject({ gratuite: true, motifGratuite: "" });
  coeur.marquerSeanceGratuite(id, true, "Proche du cabinet");
  expect(coeur.listerSeances(patientId)[0]!.motifGratuite).toBe("Proche du cabinet");
});

test("une séance gratuite ne se facture pas, et ne consomme aucun numéro", () => {
  const { coeur, patientId, seance } = cabinet();
  const gratuite = seance();
  const payante = seance("2026-12-11");
  coeur.marquerSeanceGratuite(gratuite, true, "Offerte");

  expect(() => coeur.preparerFacture(gratuite)).toThrow("Cette séance est gratuite");
  expect(() => coeur.emettreFacture(gratuite, { montantCentimes: 6000, reglement: "carte" })).toThrow("gratuite");
  expect(() => coeur.facturerEtEncaisser(gratuite, "carte")).toThrow("gratuite");
  expect(coeur.listerFactures()).toEqual([]);
  expect(coeur.emettreFacture(payante, { montantCentimes: 6000, reglement: "carte" }).numero).toBe("2026-0001");
  expect(coeur.facturesDesSeances(patientId).map((f) => f.seanceId)).toEqual([payante]);
});

test("une séance déjà facturée ne peut pas devenir gratuite", () => {
  const { coeur, seance } = cabinet();
  const id = seance();
  coeur.emettreFacture(id, { montantCentimes: 6000, reglement: "carte" });

  expect(() => coeur.marquerSeanceGratuite(id, true, "Erreur")).toThrow("a été facturée");
});

test("après l'annulation de sa facture, la séance peut devenir gratuite", () => {
  const { coeur, seance } = cabinet();
  const id = seance();
  coeur.annulerFacture(coeur.emettreFacture(id, { montantCentimes: 6000, reglement: "carte" }).id);

  coeur.marquerSeanceGratuite(id, true, "Geste commercial");

  expect(coeur.listerSeances(1)[0]).toMatchObject({ gratuite: true });
});

test("rendre la séance payante efface le commentaire et permet de la facturer", () => {
  const { coeur, patientId, seance } = cabinet();
  const id = seance();
  coeur.marquerSeanceGratuite(id, true, "Offerte");

  coeur.marquerSeanceGratuite(id, false, "ignoré");

  expect(coeur.listerSeances(patientId)[0]).toMatchObject({ gratuite: false, motifGratuite: "" });
  expect(coeur.emettreFacture(id, { montantCentimes: 6000, reglement: "cheque" }).numero).toBe("2026-0001");
});

test("une séance gratuite sort de la comptabilité mais reste dans les statistiques et l'accueil", () => {
  const { coeur, seance } = cabinet();
  const payante = seance("2026-12-10");
  const gratuite = seance("2026-12-11");
  coeur.emettreFacture(payante, { montantCentimes: 6000, reglement: "carte" });
  coeur.marquerSeanceGratuite(gratuite, true, "Offerte");

  const compta = coeur.compta("2026-12-01", "2026-12-31");
  expect(compta.seances).toEqual({ nombre: 1, sansFacture: 0, attenduCentimes: 6000, ecartCentimes: 0, etat: "coherent" });
  expect(compta.parPraticien[0]).toMatchObject({ nombreSeances: 1 });
  expect(coeur.statistiques("2026-12-01", "2026-12-31")).toMatchObject({ nombreSeances: 2, patientsVus: 1 });
  expect(coeur.tableauDeBord().seancesDuMois).toBe(2);
});

test("une séance gratuite ne laisse aucune ligne en comptabilité", () => {
  const { coeur, seance } = cabinet();
  coeur.marquerSeanceGratuite(seance(), true, "Secret médical");

  expect(coeur.compta("2026-12-01", "2026-12-31")).toMatchObject({ factures: [], totalFactureCentimes: 0 });
});

test("la rétrocession d'un remplaçant ne compte pas ses séances gratuites", () => {
  const { coeur, patientId } = cabinet();
  const sacha = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", sacha.id);
  const a = coeur.creerSeance(patientId, { date: "2026-12-03", motif: "Suivi" }).id;
  coeur.creerSeance(patientId, { date: "2026-12-04", motif: "Suivi" });
  coeur.marquerSeanceGratuite(a, true);
  coeur.deconnecter();
  coeur.deverrouiller("1234");

  expect(coeur.retrocessions("2026-12")[0]).toMatchObject({ nombreSeances: 1 });
});

test("un remplaçant ne marque gratuites que ses propres séances", () => {
  const { coeur, seance } = cabinet();
  const id = seance();
  const sacha = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", sacha.id);

  expect(() => coeur.marquerSeanceGratuite(id, true, "Non")).toThrow("Seuls son praticien et le titulaire");
});

test("rien sans le code", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("1234");

  expect(() => rouvrir().marquerSeanceGratuite(1, true)).toThrow("Application verrouillée.");
});
