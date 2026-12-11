import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ouvrirCoeur, type Coeur, type Coffre } from "../src/coeur";
import { dechiffrerSauvegarde } from "../src/coeur/sauvegarde";

const motDePasse = "tournesol-bleu-42";
let racine: string;
let cle: string;
let maintenant: Date;
const ouverts: Coeur[] = [];

/** Remplace la protection de Windows : propre à un poste, illisible sur un autre. */
const coffreDuPoste = (poste: string): Coffre => ({
  proteger: (secret) => `${poste}:${Buffer.from(secret).reverse().toString("base64")}`,
  reveler: (protege) => {
    const [origine, contenu] = protege.split(":");
    if (origine !== poste) throw new Error("secret d'un autre poste");
    return Buffer.from(Buffer.from(contenu!, "base64").reverse());
  },
});

function ouvrir(dossier = join(racine, "donnees"), poste = "cabinet"): Coeur {
  const coeur = ouvrirCoeur({ dossierDonnees: dossier, horloge: () => maintenant, coffre: coffreDuPoste(poste) });
  ouverts.push(coeur);
  return coeur;
}

function cabinet(): Coeur {
  const coeur = ouvrir();
  coeur.creerCode("1234");
  coeur.creerPatient({ nom: "Durandelle", prenom: "Camille" });
  return coeur;
}

const jours = (n: number) => new Date(maintenant.getTime() + n * 24 * 3600 * 1000);
const fichiers = () => readdirSync(cle).sort();

beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), "appli-patients-"));
  cle = join(racine, "cle-usb");
  mkdirSync(cle);
  maintenant = new Date("2026-12-11T09:00:00Z");
});
afterEach(() => {
  while (ouverts.length) {
    try {
      ouverts.pop()!.fermer();
    } catch {
      // déjà fermé par le test
    }
  }
  rmSync(racine, { recursive: true, force: true });
});

test("configurer la sauvegarde en fait une immédiatement", () => {
  const coeur = cabinet();

  coeur.configurerSauvegarde(cle, motDePasse);

  expect(fichiers()).toEqual(["sauvegarde-appli-patients-2026-12-11T09-00-00-000Z.sauvegarde"]);
  expect(coeur.etatSauvegarde()).toEqual({
    configuree: true,
    dossier: cle,
    derniere: "2026-12-11T09:00:00.000Z",
    echec: "",
    alerte: false,
  });
});

test("la sauvegarde ne contient rien de lisible", () => {
  cabinet().configurerSauvegarde(cle, motDePasse);

  const contenu = readFileSync(join(cle, fichiers()[0]!)).toString("latin1");

  expect(contenu).not.toContain("Durandelle");
  expect(contenu).not.toContain("SQLite format");
});

test("avec le bon mot de passe, la sauvegarde redonne les dossiers, même sur un autre poste", () => {
  cabinet().configurerSauvegarde(cle, motDePasse);

  const base = dechiffrerSauvegarde(readFileSync(join(cle, fichiers()[0]!)), motDePasse);

  const ailleurs = join(racine, "nouveau-pc");
  mkdirSync(ailleurs);
  writeFileSync(join(ailleurs, "cabinet.db"), base);
  const coeur = ouvrir(ailleurs, "autre-poste");
  coeur.deverrouiller("1234");
  expect(coeur.listerPatients().map((p) => p.nom)).toEqual(["Durandelle"]);
});

test("un mauvais mot de passe ou un fichier altéré sont refusés", () => {
  cabinet().configurerSauvegarde(cle, motDePasse);
  const fichier = readFileSync(join(cle, fichiers()[0]!));
  const altere = Buffer.from(fichier);
  altere[altere.length - 1]! ^= 1;

  const message = "Mot de passe incorrect ou fichier abîmé.";
  expect(() => dechiffrerSauvegarde(fichier, "un-autre-mot-de-passe")).toThrow(message);
  expect(() => dechiffrerSauvegarde(altere, motDePasse)).toThrow(message);
  expect(() => dechiffrerSauvegarde(Buffer.from("n'importe quoi"), motDePasse)).toThrow(message);
});

test.each([
  ["court", "Le mot de passe de sauvegarde doit comporter au moins 8 caractères."],
  ["", "Le mot de passe de sauvegarde doit comporter au moins 8 caractères."],
])("le mot de passe « %s » est refusé", (faible, message) => {
  const coeur = cabinet();

  expect(() => coeur.configurerSauvegarde(cle, faible)).toThrow(message);
  expect(coeur.etatSauvegarde().configuree).toBe(false);
});

test("un dossier introuvable est refusé à la configuration", () => {
  const coeur = cabinet();

  expect(() => coeur.configurerSauvegarde(join(racine, "absent"), motDePasse)).toThrow("introuvable");
  expect(coeur.etatSauvegarde().configuree).toBe(false);
});

test("à la fermeture, une sauvegarde est faite sans ressaisir le mot de passe", () => {
  cabinet().configurerSauvegarde(cle, motDePasse);
  ouverts.pop()!.fermer();
  maintenant = jours(1);

  const coeur = ouvrir();
  coeur.deverrouiller("1234");
  coeur.creerPatient({ nom: "Martin", prenom: "Paul" });

  expect(coeur.sauvegarderALaFermeture()).toBe("");
  expect(fichiers()).toHaveLength(2);
});

test("sans sauvegarde configurée, ou sans avoir saisi le code, la fermeture ne fait rien", () => {
  const coeur = cabinet();
  expect(coeur.sauvegarderALaFermeture()).toBe("");
  coeur.configurerSauvegarde(cle, motDePasse);
  ouverts.pop()!.fermer();
  maintenant = jours(1);

  expect(ouvrir().sauvegarderALaFermeture()).toBe("");

  expect(fichiers()).toHaveLength(1);
});

test.each(["un remplaçant est connecté", "tout le monde est déconnecté"])(
  "la fermeture sauvegarde même quand %s",
  (cas) => {
    const coeur = cabinet();
    coeur.configurerSauvegarde(cle, motDePasse);
    const remplacant = coeur.creerCompte("Sacha Petit", "5678");
    coeur.deconnecter();
    if (cas === "un remplaçant est connecté") coeur.deverrouiller("5678", remplacant.id);
    maintenant = jours(1);

    expect(coeur.sauvegarderALaFermeture()).toBe("");

    expect(fichiers()).toHaveLength(2);
  },
);

test("seules les 30 dernières sauvegardes sont gardées, les autres fichiers sont laissés", () => {
  const coeur = cabinet();
  writeFileSync(join(cle, "photos-de-vacances.jpg"), "x");
  coeur.configurerSauvegarde(cle, motDePasse);

  for (let n = 0; n < 32; n++) {
    maintenant = jours(1);
    coeur.sauvegarder();
  }

  const sauvegardes = fichiers().filter((f) => f.endsWith(".sauvegarde"));
  expect(sauvegardes).toHaveLength(30);
  expect(sauvegardes[0]).toContain("2026-12-14");
  expect(existsSync(join(cle, "photos-de-vacances.jpg"))).toBe(true);
});

test("clé USB retirée : l'échec est signalé et retenu, sans empêcher la fermeture", () => {
  const coeur = cabinet();
  coeur.configurerSauvegarde(cle, motDePasse);
  rmSync(cle, { recursive: true });

  expect(() => coeur.sauvegarder()).toThrow("introuvable");
  expect(coeur.sauvegarderALaFermeture()).toContain("introuvable");
  expect(coeur.etatSauvegarde().echec).toContain("introuvable");
  expect(coeur.etatSauvegarde().derniere).toBe("2026-12-11T09:00:00.000Z");

  mkdirSync(cle);
  coeur.sauvegarder();
  expect(coeur.etatSauvegarde().echec).toBe("");
});

test("sur un poste où la clé de sauvegarde est illisible, l'échec explique quoi faire", () => {
  cabinet().configurerSauvegarde(cle, motDePasse);
  ouverts.pop()!.fermer();

  const coeur = ouvrir(join(racine, "donnees"), "autre-poste");
  coeur.deverrouiller("1234");

  expect(() => coeur.sauvegarder()).toThrow("Configurez à nouveau la sauvegarde");
});

test("une alerte apparaît quand aucune sauvegarde n'a réussi depuis plus de 7 jours", () => {
  const coeur = cabinet();
  coeur.configurerSauvegarde(cle, motDePasse);

  maintenant = jours(7);
  expect(coeur.etatSauvegarde().alerte).toBe(false);
  maintenant = jours(1);
  expect(coeur.etatSauvegarde().alerte).toBe(true);
  coeur.sauvegarder();
  expect(coeur.etatSauvegarde().alerte).toBe(false);
});

test("l'alerte apparaît aussi si la sauvegarde n'a jamais été configurée", () => {
  const coeur = cabinet();
  expect(coeur.etatSauvegarde()).toMatchObject({ configuree: false, alerte: false });

  maintenant = jours(8);

  expect(coeur.etatSauvegarde().alerte).toBe(true);
});

test("la sauvegarde n'est pas accessible quand l'application est verrouillée", () => {
  cabinet();
  ouverts.pop()!.fermer();
  const coeur = ouvrir();

  expect(() => coeur.etatSauvegarde()).toThrow("Application verrouillée.");
  expect(() => coeur.configurerSauvegarde(cle, motDePasse)).toThrow("Application verrouillée.");
  expect(() => coeur.sauvegarder()).toThrow("Application verrouillée.");
});

test("une ancienne sauvegarde impossible à effacer ne fait pas passer la nouvelle pour un échec", () => {
  const coeur = cabinet();
  // Un dossier portant un nom de sauvegarde : sa suppression échoue.
  mkdirSync(join(cle, "sauvegarde-appli-patients-2000-01-01T00-00-00-000Z.sauvegarde"));
  coeur.configurerSauvegarde(cle, motDePasse);

  for (let n = 0; n < 31; n++) {
    maintenant = jours(1);
    coeur.sauvegarder();
  }

  expect(coeur.etatSauvegarde().echec).toBe("");
});
