import { expect, test } from "vitest";
import type { SaisiePatient } from "../src/coeur";
import { coeurAncien, coeurNeuf, coeurSansCode } from "./aide";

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

function cabinet(patient: SaisiePatient = { nom: "Durand", prenom: "Camille", ville: "Lyon" }) {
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

test("la facture est préremplie avec le tarif par défaut et la ville du patient", () => {
  const { coeur, seance } = cabinet();

  expect(coeur.preparerFacture(seance())).toEqual({
    destinataire: { nom: "Camille Durand", adresse: "", codePostal: "", ville: "Lyon" },
    parents: [],
    patient: "Camille Durand",
    libelle: "Séance d'ostéopathie du 10 décembre 2026",
    montantCentimes: 6000,
  });
});

test("l'adresse d'une ancienne fiche est encore proposée sur la facture", () => {
  const coeur = coeurAncien(`INSERT INTO patient (id, nom, prenom, date_naissance, adresse, code_postal, ville,
      telephone, email, profession, antecedents, responsable_nom, responsable_prenom, responsable_telephone)
    VALUES (1, 'Durand', 'Camille', '', '3 rue des Lilas', '69002', 'Lyon', '', '', '', '', '', '', '')`);
  coeur.enregistrerPraticien(praticien);
  const seance = coeur.creerSeance(1, { date: "2026-12-10", motif: "Suivi" });

  expect(coeur.preparerFacture(seance.id).destinataire).toEqual({ nom: "Camille Durand", ...adresse });
});

test("l'adresse du destinataire est facultative : son nom suffit", () => {
  const { coeur, seance } = cabinet({ nom: "Durand", prenom: "Camille" });

  const facture = coeur.emettreFacture(seance(), { reglement: "carte", montantCentimes: 6000 });

  expect(facture.destinataire).toEqual({ nom: "Camille Durand", adresse: "", codePostal: "", ville: "" });
});

test("une facture émise porte son numéro, les parties, le montant et la mention de TVA", () => {
  const { coeur, patientId, seance } = cabinet();
  const seanceId = seance();

  const { id } = coeur.emettreFacture(seanceId, { reglement: "carte", montantCentimes: 5500, ...adresse });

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
    praticienId: 1,
    remplacant: "",
    annuleeLe: null,
    reglement: { date: "2026-12-11", mode: "carte" },
  });
});

test("une facture ne contient aucune information médicale", () => {
  const { coeur, seance } = cabinet();

  const facture = coeur.emettreFacture(seance(), { reglement: "carte", montantCentimes: 6000, ...adresse });

  expect(JSON.stringify(facture)).not.toMatch(/Lombalgie|Secret médical/);
});

test("une ancienne fiche garde son responsable légal, à qui la facture est adressée, et nomme l'enfant", () => {
  const coeur = coeurAncien(`INSERT INTO patient (id, nom, prenom, date_naissance, adresse, code_postal, ville,
      telephone, email, profession, antecedents, responsable_nom, responsable_prenom, responsable_telephone)
    VALUES (1, 'Petit', 'Noa', '', '', '', '', '', '', '', '', 'Petit', 'Alix', '06 11 11 11 11')`);
  coeur.enregistrerPraticien(praticien);
  const seance = coeur.creerSeance(1, { date: "2026-12-10", motif: "Suivi" });

  const facture = coeur.emettreFacture(seance.id, { reglement: "carte", montantCentimes: 6000, ...adresse });

  expect(facture.destinataire.nom).toBe("Alix Petit");
  expect(facture.patient).toBe("Noa Petit");
});

test("les numéros se suivent sans trou, et repartent à 1 chaque année", () => {
  const { coeur: premier, rouvrir } = coeurSansCode("2026-12-31T09:00:00Z");
  premier.creerCode("1234");
  premier.enregistrerPraticien(praticien);
  const { id } = premier.creerPatient({ nom: "Durand", prenom: "Camille" });
  const facturer = (coeur: typeof premier) =>
    coeur.emettreFacture(coeur.creerSeance(id, { date: "2026-12-30", motif: "Suivi" }).id, { reglement: "carte",
      montantCentimes: 6000,
      ...adresse,
    }).numero;

  expect(facturer(premier)).toBe("2026-0001");
  // Un refus ne consomme pas de numéro.
  expect(() => premier.emettreFacture(999, { reglement: "carte", montantCentimes: 6000, ...adresse })).toThrow();
  expect(facturer(premier)).toBe("2026-0002");

  const anSuivant = rouvrir("2027-01-02T09:00:00Z");
  anSuivant.deverrouiller("1234");
  expect(facturer(anSuivant)).toBe("2027-0001");
});

test("une facture émise ne change pas quand la fiche ou les réglages changent", () => {
  const { coeur, patientId, seance } = cabinet();
  const avant = coeur.emettreFacture(seance(), { reglement: "carte", montantCentimes: 6000, ...adresse });

  coeur.modifierPatient(patientId, { nom: "Autre", prenom: "Nom" });
  coeur.enregistrerPraticien({ ...praticien, nom: "Nouveau Cabinet", tarifCentimes: 7000 });

  expect(coeur.lireFacture(avant.id)).toEqual(avant);
});

test("une séance ne se facture qu'une fois, et une séance facturée ne se supprime plus", () => {
  const { coeur, patientId, seance } = cabinet();
  const seanceId = seance();
  coeur.emettreFacture(seanceId, { reglement: "carte", montantCentimes: 6000, ...adresse });

  expect(() => coeur.preparerFacture(seanceId)).toThrow("déjà été facturée");
  expect(() => coeur.emettreFacture(seanceId, { reglement: "carte", montantCentimes: 6000, ...adresse })).toThrow("déjà été facturée");
  expect(() => coeur.supprimerSeance(seanceId)).toThrow("ne peut pas être supprimée");
  expect(coeur.listerSeances(patientId)).toHaveLength(1);
});

test.each([
  [{ montantCentimes: 0 }, "Le montant doit être supérieur à zéro."],
  [{ montantCentimes: 10.5 }, "Le montant doit être supérieur à zéro."],
])("une facture avec %o est refusée", (defaut, message) => {
  const { coeur, seance } = cabinet();

  expect(() => coeur.emettreFacture(seance(), { reglement: "carte", ...adresse, ...defaut })).toThrow(message);
  expect(coeur.listerFactures()).toEqual([]);
});

test("sans informations du praticien, on ne peut pas facturer", () => {
  const coeur = coeurNeuf();
  const patient = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const seance = coeur.creerSeance(patient.id, { date: "2026-12-10", motif: "Suivi" });

  expect(() => coeur.emettreFacture(seance.id, { reglement: "carte", montantCentimes: 6000, ...adresse })).toThrow(
    "Renseignez d'abord vos informations professionnelles",
  );
});

test("les factures se listent de la plus récente à la plus ancienne, au besoin par patient", () => {
  const { coeur, patientId, seance } = cabinet();
  coeur.emettreFacture(seance(), { reglement: "carte", montantCentimes: 6000, ...adresse });
  coeur.emettreFacture(seance(), { reglement: "carte", montantCentimes: 6000, ...adresse });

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
    () => verrouille.emettreFacture(1, { reglement: "carte", montantCentimes: 6000, ...adresse }),
    () => verrouille.listerFactures(),
    () => verrouille.lireFacture(1),
  ]) {
    expect(operation).toThrow("Application verrouillée.");
  }
});

test("le SIRET est facultatif : sans lui, on facture et la facture n'en porte pas", () => {
  const { coeur, seance } = cabinet();
  coeur.enregistrerPraticien({ ...praticien, siret: "  " });

  const facture = coeur.emettreFacture(seance(), { reglement: "carte", montantCentimes: 6000, ...adresse });

  expect(coeur.lirePraticien().siret).toBe("");
  expect(facture.praticien.siret).toBe("");
});
