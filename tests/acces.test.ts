import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { coeurSansCode } from "./aide";

test("au premier lancement, il faut créer un code, et un code de secours est donné", () => {
  const { coeur } = coeurSansCode();
  expect(coeur.etatAcces()).toBe("a_creer");

  const { codeSecours } = coeur.creerCode("4821");

  expect(codeSecours).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
  expect(coeur.etatAcces()).toBe("ouvert");
});

test.each(["123", "12345", "abcd", "12 4", ""])("le code « %s » est refusé : il faut 4 chiffres", (code) => {
  const { coeur } = coeurSansCode();

  expect(() => coeur.creerCode(code)).toThrow("Le code doit comporter 4 chiffres.");
  expect(coeur.etatAcces()).toBe("a_creer");
});

test("un code déjà créé ne peut pas être remplacé par une nouvelle création", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("4821");

  expect(() => rouvrir().creerCode("0000")).toThrow("Un code existe déjà.");
});

test("à l'ouverture suivante, l'application est verrouillée jusqu'au bon code", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("4821");

  const relance = rouvrir();

  expect(relance.etatAcces()).toBe("verrouille");
  expect(() => relance.deverrouiller("0000")).toThrow("Code incorrect.");
  expect(relance.etatAcces()).toBe("verrouille");
  relance.deverrouiller("4821");
  expect(relance.etatAcces()).toBe("ouvert");
});

test("il n'y a pas de limite d'essais", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("4821");
  const relance = rouvrir();

  for (let essai = 0; essai < 8; essai++) expect(() => relance.deverrouiller("0000")).toThrow("Code incorrect.");

  relance.deverrouiller("4821");
});

test.each([
  ["verrouillée", true],
  ["sans code", false],
])("aucune donnée n'est accessible quand l'application est %s", (_cas, avecCode) => {
  const { coeur, rouvrir } = coeurSansCode();
  if (avecCode) coeur.creerCode("4821");
  const ferme = rouvrir();
  const patient = { nom: "Durand", prenom: "Camille" };
  const seance = { date: "2026-12-10", motif: "Suivi" };

  for (const operation of [
    () => ferme.listerPatients(),
    () => ferme.lirePatient(1),
    () => ferme.creerPatient(patient),
    () => ferme.modifierPatient(1, patient),
    () => ferme.chercherDoublons(patient),
    () => ferme.listerSeances(1),
    () => ferme.creerSeance(1, seance),
    () => ferme.modifierSeance(1, seance),
    () => ferme.supprimerSeance(1),
  ]) {
    expect(operation).toThrow("Application verrouillée.");
  }
});

test("le code de secours permet de choisir un nouveau code, et il est alors remplacé", () => {
  const { coeur, rouvrir } = coeurSansCode();
  const { codeSecours } = coeur.creerCode("4821");
  const relance = rouvrir();

  // Saisi sans tirets et en minuscules, il est accepté.
  const nouveau = relance.reinitialiserCode(codeSecours.replaceAll("-", "").toLowerCase(), "1357");

  expect(relance.etatAcces()).toBe("ouvert");
  expect(nouveau.codeSecours).not.toBe(codeSecours);
  const encore = rouvrir();
  expect(() => encore.deverrouiller("4821")).toThrow("Code incorrect.");
  expect(() => encore.reinitialiserCode(codeSecours, "2468")).toThrow("Code de secours incorrect.");
  encore.deverrouiller("1357");
});

test("un mauvais code de secours ne change rien", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("4821");
  const relance = rouvrir();

  expect(() => relance.reinitialiserCode("AAAA-AAAA-AAAA-AAAA", "1357")).toThrow("Code de secours incorrect.");
  expect(relance.etatAcces()).toBe("verrouille");
  relance.deverrouiller("4821");
});

test("le code se change en donnant l'ancien ; le code de secours reste valable", () => {
  const { coeur, rouvrir } = coeurSansCode();
  const { codeSecours } = coeur.creerCode("4821");

  expect(() => coeur.changerCode("0000", "1357")).toThrow("Code actuel incorrect.");
  coeur.changerCode("4821", "1357");

  const relance = rouvrir();
  relance.deverrouiller("1357");
  rouvrir().reinitialiserCode(codeSecours, "2468");
});

test("on ne peut pas changer le code d'une application verrouillée", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("4821");

  expect(() => rouvrir().changerCode("4821", "1357")).toThrow("Application verrouillée.");
});

test("ni le code ni le code de secours ne sont écrits en clair dans la base", () => {
  const { coeur, dossier } = coeurSansCode();
  const { codeSecours } = coeur.creerCode("4821");

  const base = new DatabaseSync(join(dossier, "cabinet.db"), { readOnly: true });
  const valeurs = base.prepare("SELECT valeur FROM reglage").all().map((l) => String(l.valeur));
  base.close();

  expect(valeurs).not.toContain("4821");
  expect(valeurs.join()).not.toContain(codeSecours);
  expect(valeurs.join()).not.toContain(codeSecours.replaceAll("-", ""));
});

