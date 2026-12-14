import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ouvrirCoeur, type Coeur, type Coffre } from "../src/coeur";
import { migrations } from "../src/coeur/migrations";

const motDePasse = "tournesol-bleu-42";
const adresse = { adresse: "3 rue des Lilas", codePostal: "69002", ville: "Lyon" };
let racine: string;
let cle: string;
let maintenant: Date;
const ouverts: Coeur[] = [];

const coffreDuPoste = (poste: string): Coffre => ({
  proteger: (secret) => `${poste}:${secret.toString("base64")}`,
  reveler: (protege) => {
    const [origine, contenu] = protege.split(":");
    if (origine !== poste) throw new Error("secret d'un autre poste");
    return Buffer.from(contenu!, "base64");
  },
});

function ouvrir(poste = "cabinet", schema = migrations): Coeur {
  const coeur = ouvrirCoeur({
    dossierDonnees: join(racine, poste),
    horloge: () => maintenant,
    coffre: coffreDuPoste(poste),
    migrations: schema,
  });
  ouverts.push(coeur);
  return coeur;
}

function facturer(coeur: Coeur): string {
  const patient = coeur.listerPatients()[0]!;
  const seance = coeur.creerSeance(patient.id, { date: "2026-12-10", motif: "Suivi" });
  return coeur.emettreFacture(seance.id, { reglement: "carte", montantCentimes: 6000, ...adresse }).numero;
}

/** Un cabinet avec un patient et une facture, puis sa sauvegarde sur la clé. */
function cabinetSauvegarde() {
  const coeur = ouvrir();
  coeur.creerCode("1234");
  coeur.enregistrerPraticien({
    nom: "Dominique Exemple",
    ...adresse,
    siret: "12345678900012",
    numeroProfessionnel: "RPPS 10000000000",
    tarifCentimes: 6000,
  });
  coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  facturer(coeur);
  coeur.configurerSauvegarde(cle, motDePasse);
  return { coeur, fichier: join(cle, readdirSync(cle)[0]!) };
}

const noms = (coeur: Coeur) => coeur.listerPatients().map((p) => p.nom);

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), "appli-patients-"));
  cle = join(racine, "cle-usb");
  mkdirSync(cle);
  maintenant = new Date("2026-12-11T09:00:00Z");
});
afterEach(() => {
  while (ouverts.length) ouverts.pop()!.fermer();
  rmSync(racine, { recursive: true, force: true });
});

test("sur un PC neuf, dès le premier lancement, on retrouve ses dossiers et son code", () => {
  const { fichier } = cabinetSauvegarde();

  ouvrir("nouveau-pc").restaurerSauvegarde(fichier, motDePasse);

  const coeur = ouvrir("nouveau-pc");
  expect(coeur.etatAcces()).toBe("verrouille");
  coeur.deverrouiller("1234");
  expect(noms(coeur)).toEqual(["Durand"]);
  expect(coeur.listerFactures().map((f) => f.numero)).toEqual(["2026-0001"]);
});

test("sur le nouveau PC, la sauvegarde refonctionne sans être reconfigurée", () => {
  const { fichier } = cabinetSauvegarde();
  ouvrir("nouveau-pc").restaurerSauvegarde(fichier, motDePasse);
  const coeur = ouvrir("nouveau-pc");
  coeur.deverrouiller("1234");
  maintenant = new Date("2026-12-12T09:00:00Z");

  coeur.sauvegarder();

  expect(readdirSync(cle)).toHaveLength(2);
});

test("depuis les réglages, la restauration remplace les données et garde une copie de l'état précédent", () => {
  const { coeur, fichier } = cabinetSauvegarde();
  coeur.creerPatient({ nom: "Martin", prenom: "Paul" });

  coeur.restaurerSauvegarde(fichier, motDePasse);

  const apres = ouvrir();
  apres.deverrouiller("1234");
  expect(noms(apres)).toEqual(["Durand"]);
  const copies = readdirSync(join(racine, "cabinet", "copies"));
  expect(copies).toEqual(["avant-restauration-2026-12-11T09-00-00-000Z.db"]);
  // La copie contient bien ce qui existait juste avant.
  mkdirSync(join(racine, "verification"));
  writeFileSync(join(racine, "verification", "cabinet.db"), readFileSync(join(racine, "cabinet", "copies", copies[0]!)));
  const copie = ouvrir("verification");
  copie.deverrouiller("1234");
  expect(noms(copie)).toEqual(["Durand", "Martin"]);
});

test.each([
  ["un mauvais mot de passe", "pas-le-bon-mot", false],
  ["un fichier altéré", motDePasse, true],
])("avec %s, rien n'est touché", (_cas, secret, alterer) => {
  const { coeur, fichier } = cabinetSauvegarde();
  coeur.creerPatient({ nom: "Martin", prenom: "Paul" });
  if (alterer) {
    const contenu = readFileSync(fichier);
    contenu[contenu.length - 1]! ^= 1;
    writeFileSync(fichier, contenu);
  }

  expect(() => coeur.restaurerSauvegarde(fichier, secret)).toThrow("Mot de passe incorrect ou fichier abîmé.");

  expect(noms(coeur)).toEqual(["Durand", "Martin"]);
});

test("un fichier introuvable est signalé", () => {
  const { coeur } = cabinetSauvegarde();

  expect(() => coeur.restaurerSauvegarde(join(cle, "absent"), motDePasse)).toThrow("introuvable");
});

test("une sauvegarde faite par une version plus récente est refusée sans rien toucher", () => {
  const recent = ouvrir("recent", [...migrations, "CREATE TABLE futur (id INTEGER)"]);
  recent.creerCode("1234");
  recent.configurerSauvegarde(cle, motDePasse);
  const fichier = join(cle, readdirSync(cle)[0]!);
  const coeur = ouvrir("ancien");
  coeur.creerCode("5678");
  coeur.creerPatient({ nom: "Martin", prenom: "Paul" });

  expect(() => coeur.restaurerSauvegarde(fichier, motDePasse)).toThrow("version plus récente");

  expect(noms(coeur)).toEqual(["Martin"]);
});

test("on ne peut pas restaurer par-dessus une application verrouillée", () => {
  const { coeur, fichier } = cabinetSauvegarde();
  coeur.fermer();

  expect(() => ouvrir().restaurerSauvegarde(fichier, motDePasse)).toThrow("Application verrouillée.");
});

function restaure() {
  const { coeur, fichier } = cabinetSauvegarde();
  // Une facture émise après la sauvegarde : son numéro a été remis à un patient.
  facturer(coeur);
  coeur.restaurerSauvegarde(fichier, motDePasse);
  const apres = ouvrir();
  apres.deverrouiller("1234");
  return apres;
}

test("après une restauration, il faut confirmer le prochain numéro avant de facturer", () => {
  const coeur = restaure();

  expect(coeur.verificationNumerotation()).toEqual({
    dateSauvegarde: "2026-12-11T09:00:00.000Z",
    annee: 2026,
    rangPropose: 2,
  });
  expect(() => facturer(coeur)).toThrow("Confirmez d'abord le prochain numéro de facture");
});

test("on peut fixer le prochain numéro pour ne pas réattribuer ceux déjà remis", () => {
  const coeur = restaure();

  coeur.confirmerNumerotation(3);

  expect(coeur.verificationNumerotation()).toBeNull();
  expect(facturer(coeur)).toBe("2026-0003");
  expect(facturer(coeur)).toBe("2026-0004");
});

test.each([1, 0, 2.5])("le prochain numéro ne peut pas être %s, déjà pris ou invalide", (rang) => {
  expect(() => restaure().confirmerNumerotation(rang)).toThrow("au moins égal à 2");
});

test("hors restauration, la numérotation ne peut pas être modifiée", () => {
  const { coeur } = cabinetSauvegarde();

  expect(coeur.verificationNumerotation()).toBeNull();
  expect(() => coeur.confirmerNumerotation(50)).toThrow("qu'après une restauration");
});

test("si le nouveau poste ne peut pas protéger la clé, la sauvegarde est à configurer à nouveau", () => {
  const { fichier } = cabinetSauvegarde();
  const sansProtection = () => {
    const coeur = ouvrirCoeur({ dossierDonnees: join(racine, "sans-coffre"), horloge: () => maintenant });
    ouverts.push(coeur);
    return coeur;
  };
  sansProtection().restaurerSauvegarde(fichier, motDePasse);

  const coeur = sansProtection();
  coeur.deverrouiller("1234");

  expect(coeur.etatSauvegarde().configuree).toBe(false);
});

test("le cœur indique qu'il est fermé après une restauration, pas après un refus", () => {
  const { coeur, fichier } = cabinetSauvegarde();

  expect(() => coeur.restaurerSauvegarde(fichier, "pas-le-bon-mot")).toThrow();
  expect(coeur.estFerme()).toBe(false);
  coeur.restaurerSauvegarde(fichier, motDePasse);
  expect(coeur.estFerme()).toBe(true);
});
