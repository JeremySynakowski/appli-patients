import { expect, test } from "vitest";
import type { SaisiePatient } from "../src/coeur";
import { coeurNeuf, coeurSansCode } from "./aide";

const praticien = {
  nom: "Dominique Exemple",
  adresse: "1 place Fictive",
  codePostal: "69001",
  ville: "Lyon",
  siret: "123 456 789 00012",
  numeroProfessionnel: "RPPS 10000000000",
  tarifCentimes: 6000,
};
const adresse = { adresse: "3 rue des Lilas", codePostal: "69002", ville: "Lyon" };

function cabinet(patient: SaisiePatient = { nom: "Durand", prenom: "Camille", ...adresse }) {
  const coeur = coeurNeuf("2026-12-11T09:00:00Z");
  coeur.enregistrerPraticien(praticien);
  const { id: patientId } = coeur.creerPatient(patient);
  const seance = () => coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Lombalgie", compteRendu: "Secret médical" }).id;
  return { coeur, patientId, seance };
}

test("les informations du praticien s'enregistrent et se relisent", () => {
  const coeur = coeurNeuf();
  expect(coeur.lirePraticien()).toMatchObject({ nom: "", tarifCentimes: 0 });

  coeur.enregistrerPraticien({ ...praticien, nom: "  Dominique Exemple " });

  expect(coeur.lirePraticien()).toEqual({ ...praticien, siret: "12345678900012" });
});

test.each([
  [{ nom: "" }, "Renseignez le nom."],
  [{ adresse: " " }, "Renseignez l'adresse."],
  [{ codePostal: "" }, "Renseignez le code postal."],
  [{ ville: "" }, "Renseignez la ville."],
  [{ siret: "123" }, "Le SIRET doit comporter 14 chiffres."],
  [{ numeroProfessionnel: "" }, "Renseignez le numéro professionnel."],
  [{ tarifCentimes: 0 }, "Le montant doit être supérieur à zéro."],
])("des informations praticien avec %o sont refusées", (defaut, message) => {
  expect(() => coeurNeuf().enregistrerPraticien({ ...praticien, ...defaut })).toThrow(message);
});

test("la facture est préremplie avec le tarif par défaut et l'adresse du patient", () => {
  const { coeur, seance } = cabinet();

  expect(coeur.preparerFacture(seance())).toEqual({
    destinataire: { nom: "Camille Durand", ...adresse },
    patient: "Camille Durand",
    libelle: "Séance d'ostéopathie du 10 décembre 2026",
    montantCentimes: 6000,
  });
});

test("une facture émise porte son numéro, les parties, le montant et la mention de TVA", () => {
  const { coeur, patientId, seance } = cabinet();
  const seanceId = seance();

  const { id } = coeur.emettreFacture(seanceId, { montantCentimes: 5500, ...adresse });

  const { tarifCentimes: _tarif, siret: _siret, ...identite } = praticien;
  expect(coeur.lireFacture(id)).toEqual({
    id,
    numero: "2026-0001",
    dateEmission: "2026-12-11",
    praticien: { ...identite, siret: "12345678900012" },
    destinataire: { nom: "Camille Durand", ...adresse },
    patient: "Camille Durand",
    libelle: "Séance d'ostéopathie du 10 décembre 2026",
    montantCentimes: 5500,
    mentionTva: "TVA non applicable, article 261-4-1° du CGI",
    patientId,
    seanceId,
    annule: null,
    annuleePar: null,
    reglement: null,
  });
});

test("une facture ne contient aucune information médicale", () => {
  const { coeur, seance } = cabinet();

  const facture = coeur.emettreFacture(seance(), { montantCentimes: 6000, ...adresse });

  expect(JSON.stringify(facture)).not.toMatch(/Lombalgie|Secret médical/);
});

test("pour un mineur, la facture est adressée au responsable légal et nomme l'enfant", () => {
  const { coeur, seance } = cabinet({
    nom: "Petit",
    prenom: "Noa",
    responsablePrenom: "Alix",
    responsableNom: "Petit",
    ...adresse,
  });

  const facture = coeur.emettreFacture(seance(), { montantCentimes: 6000, ...adresse });

  expect(facture.destinataire.nom).toBe("Alix Petit");
  expect(facture.patient).toBe("Noa Petit");
});

test("les numéros se suivent sans trou, et repartent à 1 chaque année", () => {
  const { coeur: premier, rouvrir } = coeurSansCode("2026-12-31T09:00:00Z");
  premier.creerCode("1234");
  premier.enregistrerPraticien(praticien);
  const { id } = premier.creerPatient({ nom: "Durand", prenom: "Camille" });
  const facturer = (coeur: typeof premier) =>
    coeur.emettreFacture(coeur.creerSeance(id, { date: "2026-12-30", motif: "Suivi" }).id, {
      montantCentimes: 6000,
      ...adresse,
    }).numero;

  expect(facturer(premier)).toBe("2026-0001");
  // Un refus ne consomme pas de numéro.
  expect(() => premier.emettreFacture(999, { montantCentimes: 6000, ...adresse })).toThrow();
  expect(facturer(premier)).toBe("2026-0002");

  const anSuivant = rouvrir("2027-01-02T09:00:00Z");
  anSuivant.deverrouiller("1234");
  expect(facturer(anSuivant)).toBe("2027-0001");
});

test("une facture émise ne change pas quand la fiche ou les réglages changent", () => {
  const { coeur, patientId, seance } = cabinet();
  const avant = coeur.emettreFacture(seance(), { montantCentimes: 6000, ...adresse });

  coeur.modifierPatient(patientId, { nom: "Autre", prenom: "Nom" });
  coeur.enregistrerPraticien({ ...praticien, nom: "Nouveau Cabinet", tarifCentimes: 7000 });

  expect(coeur.lireFacture(avant.id)).toEqual(avant);
});

test("une séance ne se facture qu'une fois, et une séance facturée ne se supprime plus", () => {
  const { coeur, patientId, seance } = cabinet();
  const seanceId = seance();
  coeur.emettreFacture(seanceId, { montantCentimes: 6000, ...adresse });

  expect(() => coeur.preparerFacture(seanceId)).toThrow("déjà été facturée");
  expect(() => coeur.emettreFacture(seanceId, { montantCentimes: 6000, ...adresse })).toThrow("déjà été facturée");
  expect(() => coeur.supprimerSeance(seanceId)).toThrow("ne peut pas être supprimée");
  expect(coeur.listerSeances(patientId)).toHaveLength(1);
});

test.each([
  [{ montantCentimes: 0 }, "Le montant doit être supérieur à zéro."],
  [{ montantCentimes: 10.5 }, "Le montant doit être supérieur à zéro."],
  [{ adresse: "" }, "Renseignez l'adresse."],
  [{ codePostal: "" }, "Renseignez le code postal."],
  [{ ville: "" }, "Renseignez la ville."],
])("une facture avec %o est refusée", (defaut, message) => {
  const { coeur, seance } = cabinet();

  expect(() => coeur.emettreFacture(seance(), { montantCentimes: 6000, ...adresse, ...defaut })).toThrow(message);
  expect(coeur.listerFactures()).toEqual([]);
});

test("sans informations du praticien, on ne peut pas facturer", () => {
  const coeur = coeurNeuf();
  const patient = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const seance = coeur.creerSeance(patient.id, { date: "2026-12-10", motif: "Suivi" });

  expect(() => coeur.emettreFacture(seance.id, { montantCentimes: 6000, ...adresse })).toThrow(
    "Renseignez d'abord vos informations professionnelles",
  );
});

test("l'adresse saisie à la facturation complète une fiche qui n'en avait pas, sans en écraser une", () => {
  const sans = cabinet({ nom: "Durand", prenom: "Camille" });
  sans.coeur.emettreFacture(sans.seance(), { montantCentimes: 6000, ...adresse });
  expect(sans.coeur.lirePatient(sans.patientId)).toMatchObject(adresse);

  const avec = cabinet();
  avec.coeur.emettreFacture(avec.seance(), { montantCentimes: 6000, ...adresse, ville: "Paris" });
  expect(avec.coeur.lirePatient(avec.patientId).ville).toBe("Lyon");
});

test("les factures se listent de la plus récente à la plus ancienne, au besoin par patient", () => {
  const { coeur, patientId, seance } = cabinet();
  coeur.emettreFacture(seance(), { montantCentimes: 6000, ...adresse });
  coeur.emettreFacture(seance(), { montantCentimes: 6000, ...adresse });

  expect(coeur.listerFactures().map((f) => f.numero)).toEqual(["2026-0002", "2026-0001"]);
  expect(coeur.listerFactures(patientId)).toHaveLength(2);
  expect(coeur.listerFactures(patientId + 1)).toEqual([]);
});

test("les factures ne sont pas accessibles quand l'application est verrouillée", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("1234");
  const verrouille = rouvrir();

  for (const operation of [
    () => verrouille.lirePraticien(),
    () => verrouille.enregistrerPraticien(praticien),
    () => verrouille.preparerFacture(1),
    () => verrouille.emettreFacture(1, { montantCentimes: 6000, ...adresse }),
    () => verrouille.listerFactures(),
    () => verrouille.lireFacture(1),
  ]) {
    expect(operation).toThrow("Application verrouillée.");
  }
});

test("le SIRET est facultatif : sans lui, on facture et la facture n'en porte pas", () => {
  const { coeur, seance } = cabinet();
  coeur.enregistrerPraticien({ ...praticien, siret: "  " });

  const facture = coeur.emettreFacture(seance(), { montantCentimes: 6000, ...adresse });

  expect(coeur.lirePraticien().siret).toBe("");
  expect(facture.praticien.siret).toBe("");
});
