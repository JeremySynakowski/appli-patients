import { randomBytes, scryptSync } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { ouvrirCoeur } from "../src/coeur";
import { migrations } from "../src/coeur/migrations";
import { coeurSansCode } from "./aide";

/** L'empreinte telle que la v1 l'enregistrait. */
function empreinteV1(secret: string): string {
  const sel = randomBytes(16);
  const calculee = scryptSync(secret, sel, 32, { N: 2 ** 15, maxmem: 64 * 1024 * 1024 });
  return `${sel.toString("hex")}:${calculee.toString("hex")}`;
}

test("une base v1 garde son code et son code de secours, devenus ceux de l'admin, auteur des séances", () => {
  const dossier = mkdtempSync(join(tmpdir(), "appli-patients-"));
  const v1 = new DatabaseSync(join(dossier, "cabinet.db"));
  for (const migration of migrations.slice(0, 7)) v1.exec(migration);
  v1.exec("PRAGMA user_version = 7");
  const reglage = v1.prepare("INSERT INTO reglage (cle, valeur) VALUES (?, ?)");
  reglage.run("code_empreinte", empreinteV1("4821"));
  reglage.run("secours_empreinte", empreinteV1("AAAABBBBCCCCDDDD"));
  reglage.run("praticien", JSON.stringify({ nom: "Alix Martin" }));
  v1.exec(`INSERT INTO patient VALUES (1, 'Durand', 'Camille', '', '', '', '', '', '', '', '', '', '', '', 0);
    INSERT INTO seance VALUES (1, 1, '2026-12-10', 'Suivi', '')`);
  v1.close();

  let coeur = ouvrirCoeur({ dossierDonnees: dossier, horloge: () => new Date("2026-12-11T09:00:00Z") });
  try {
    expect(coeur.etatAcces()).toBe("verrouille");
    expect(coeur.comptesDeConnexion()).toEqual([{ id: 1, nom: "Alix Martin", role: "admin", actif: true }]);
    coeur.deverrouiller("4821");
    expect(coeur.listerSeances(1)).toMatchObject([{ motif: "Suivi", praticienId: 1, praticienNom: "Alix Martin" }]);

    coeur.fermer();
    coeur = ouvrirCoeur({ dossierDonnees: dossier, horloge: () => new Date("2026-12-12T09:00:00Z") });
    coeur.reinitialiserCode("AAAA-BBBB-CCCC-DDDD", "1357");
    expect(coeur.compteConnecte()?.role).toBe("admin");
  } finally {
    coeur.fermer();
    rmSync(dossier, { recursive: true, force: true });
  }
});

/** Un cabinet avec un titulaire (code 1234) et un remplaçant (code 5678), le titulaire connecté. */
function cabinet() {
  const { coeur, rouvrir, dossier } = coeurSansCode();
  coeur.creerCode("1234");
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  const patient = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const seance = coeur.creerSeance(patient.id, { date: "2026-12-10", motif: "Suivi" });
  const passerAuRemplacant = () => {
    coeur.deconnecter();
    coeur.deverrouiller("5678", remplacant.id);
  };
  return { coeur, rouvrir, dossier, remplacant, patient, seance, passerAuRemplacant };
}

test("chacun se connecte sous son nom avec son propre code", () => {
  const { rouvrir, remplacant } = cabinet();
  const coeur = rouvrir();

  expect(coeur.comptesDeConnexion().map((c) => c.nom)).toEqual(["Titulaire", "Sacha Petit"]);
  expect(() => coeur.deverrouiller("1234", remplacant.id)).toThrow("Code incorrect.");
  expect(() => coeur.deverrouiller("5678")).toThrow("Code incorrect.");
  coeur.deverrouiller("5678", remplacant.id);

  expect(coeur.compteConnecte()).toMatchObject({ nom: "Sacha Petit", role: "remplacant" });
});

test("après déconnexion, plus rien n'est accessible", () => {
  const { coeur } = cabinet();

  coeur.deconnecter();

  expect(coeur.etatAcces()).toBe("verrouille");
  expect(coeur.compteConnecte()).toBeNull();
  expect(() => coeur.listerPatients()).toThrow("Application verrouillée.");
});

test("le titulaire renomme un remplaçant et lui donne un nouveau code", () => {
  const { coeur, remplacant } = cabinet();

  coeur.renommerCompte(remplacant.id, " Sacha Grand ");
  coeur.changerCodeCompte(remplacant.id, "2468");

  coeur.deconnecter();
  expect(() => coeur.deverrouiller("5678", remplacant.id)).toThrow("Code incorrect.");
  coeur.deverrouiller("2468", remplacant.id);
  expect(coeur.compteConnecte()?.nom).toBe("Sacha Grand");
});

test("un compte désactivé ne peut plus se connecter, mais ses séances gardent son nom", () => {
  const { coeur, remplacant, patient, passerAuRemplacant } = cabinet();
  passerAuRemplacant();
  coeur.creerSeance(patient.id, { date: "2026-12-11", motif: "Contrôle" });
  coeur.deconnecter();
  coeur.deverrouiller("1234");

  coeur.desactiverCompte(remplacant.id);

  expect(coeur.comptesDeConnexion().map((c) => c.id)).toEqual([1]);
  expect(coeur.listerComptes()).toMatchObject([{ id: 1 }, { id: remplacant.id, actif: false }]);
  expect(coeur.listerSeances(patient.id)[0]).toMatchObject({ praticienNom: "Sacha Petit" });
  expect(passerAuRemplacant).toThrow("Code incorrect.");

  coeur.deverrouiller("1234");
  coeur.reactiverCompte(remplacant.id);
  passerAuRemplacant();
});

test("un nom vide ou un code qui n'a pas 4 chiffres sont refusés", () => {
  const { coeur } = cabinet();

  expect(() => coeur.creerCompte("  ", "1111")).toThrow("Renseignez le nom.");
  expect(() => coeur.creerCompte("Noa", "12")).toThrow("Le code doit comporter 4 chiffres.");
});

test("le compte du titulaire ne se désactive pas", () => {
  const { coeur } = cabinet();

  expect(() => coeur.desactiverCompte(1)).toThrow("Le compte du titulaire ne se modifie pas ici.");
});

test("un remplaçant voit, crée et modifie les fiches du cabinet", () => {
  const { coeur, patient, passerAuRemplacant } = cabinet();
  passerAuRemplacant();

  coeur.modifierPatient(patient.id, { nom: "Durand", prenom: "Camille", ville: "Lyon" });
  coeur.creerPatient({ nom: "Leroy", prenom: "Maé" });

  expect(coeur.listerPatients().map((p) => p.nom)).toEqual(["Durand", "Leroy"]);
  expect(coeur.lirePatient(patient.id).ville).toBe("Lyon");
});

test("un remplaçant voit tout l'historique, mais ne modifie et ne supprime que ses séances", () => {
  const { coeur, remplacant, patient, seance, passerAuRemplacant } = cabinet();
  passerAuRemplacant();
  const sienne = coeur.creerSeance(patient.id, { date: "2026-12-11", motif: "Contrôle" });
  const saisie = { date: "2026-12-11", motif: "Corrigé" };
  const refus = "Seuls son praticien et le titulaire peuvent modifier ou supprimer cette séance.";

  expect(coeur.listerSeances(patient.id).map((s) => s.praticienId)).toEqual([remplacant.id, 1]);
  expect(() => coeur.modifierSeance(seance.id, saisie)).toThrow(refus);
  expect(() => coeur.supprimerSeance(seance.id)).toThrow(refus);
  expect(coeur.modifierSeance(sienne.id, saisie)).toMatchObject({ motif: "Corrigé", praticienId: remplacant.id });
  coeur.supprimerSeance(sienne.id);
});

test("le titulaire modifie les séances d'un remplaçant, qui en reste l'auteur", () => {
  const { coeur, remplacant, patient, passerAuRemplacant } = cabinet();
  passerAuRemplacant();
  const { id } = coeur.creerSeance(patient.id, { date: "2026-12-11", motif: "Contrôle" });
  coeur.deconnecter();
  coeur.deverrouiller("1234");

  expect(coeur.modifierSeance(id, { date: "2026-12-11", motif: "Relu" })).toMatchObject({
    praticienId: remplacant.id,
  });
});

test("ce qui est réservé au titulaire est refusé à un remplaçant", () => {
  const { coeur, remplacant, patient, seance, passerAuRemplacant } = cabinet();
  passerAuRemplacant();
  const facture = { adresse: "1 rue Fictive", codePostal: "69000", ville: "Lyon", montantCentimes: 6000 };
  const praticien = { nom: "X", adresse: "X", codePostal: "X", ville: "X", siret: "", numeroProfessionnel: "X", tarifCentimes: 1 };

  for (const operation of [
    () => coeur.archiverPatient(patient.id),
    () => coeur.reactiverPatient(patient.id),
    () => coeur.supprimerPatient(patient.id, "Durand"),
    () => coeur.preparerFacture(seance.id),
    () => coeur.emettreFacture(seance.id, facture),
    () => coeur.listerFactures(),
    () => coeur.lireFacture(1),
    () => coeur.annulerFacture(1),
    () => coeur.verificationNumerotation(),
    () => coeur.confirmerNumerotation(1),
    () => coeur.enregistrerReglement(1, { date: "2026-12-11", mode: "especes" }),
    () => coeur.facturesEnAttente(),
    () => coeur.encaissements("2026-01-01", "2026-12-31"),
    () => coeur.lirePraticien(),
    () => coeur.enregistrerPraticien(praticien),
    () => coeur.etatSauvegarde(),
    () => coeur.configurerSauvegarde("/tmp", "mot de passe fictif"),
    () => coeur.sauvegarder(),
    () => coeur.restaurerSauvegarde("/tmp/absent.sauvegarde", "mot de passe fictif"),
    () => coeur.listerComptes(),
    () => coeur.creerCompte("Noa", "1111"),
    () => coeur.renommerCompte(remplacant.id, "Noa"),
    () => coeur.changerCodeCompte(remplacant.id, "1111"),
    () => coeur.desactiverCompte(remplacant.id),
    () => coeur.reactiverCompte(remplacant.id),
  ]) {
    expect(operation).toThrow("Réservé au titulaire du cabinet.");
  }
});

test("un remplaçant change son propre code, pas celui du titulaire", () => {
  const { coeur, remplacant, passerAuRemplacant } = cabinet();
  passerAuRemplacant();

  expect(() => coeur.changerCode("1234", "9999")).toThrow("Code actuel incorrect.");
  coeur.changerCode("5678", "9999");

  coeur.deconnecter();
  coeur.deverrouiller("1234");
  coeur.deconnecter();
  coeur.deverrouiller("9999", remplacant.id);
});
