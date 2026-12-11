import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ouvrirCoeur } from "../src/coeur";
import { migrations } from "../src/coeur/migrations";

let dossier: string;
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "appli-patients-"));
});
afterEach(() => {
  rmSync(dossier, { recursive: true, force: true });
});

const horloge = (iso: string) => () => new Date(iso);

test("au premier lancement, l'accueil donne la date de mise en service", () => {
  const coeur = ouvrirCoeur({ dossierDonnees: dossier, horloge: horloge("2026-12-11T09:00:00Z") });

  expect(coeur.accueil()).toEqual({ miseEnService: "2026-12-11T09:00:00.000Z" });
  coeur.fermer();
});

test("les données sont conservées d'un lancement à l'autre", () => {
  ouvrirCoeur({ dossierDonnees: dossier, horloge: horloge("2026-12-11T09:00:00Z") }).fermer();

  const coeur = ouvrirCoeur({ dossierDonnees: dossier, horloge: horloge("2027-03-01T09:00:00Z") });

  expect(coeur.accueil()).toEqual({ miseEnService: "2026-12-11T09:00:00.000Z" });
  coeur.fermer();
});

const nouvelleMigration = "CREATE TABLE essai (id INTEGER PRIMARY KEY)";
const copies = () => (existsSync(join(dossier, "copies")) ? readdirSync(join(dossier, "copies")) : []);

test("aucune copie n'est faite à la création de la base", () => {
  ouvrirCoeur({ dossierDonnees: dossier, horloge: horloge("2026-12-11T09:00:00Z") }).fermer();

  expect(copies()).toEqual([]);
});

test("avant de migrer une base existante, une copie utilisable en est gardée", () => {
  ouvrirCoeur({ dossierDonnees: dossier, horloge: horloge("2026-12-11T09:00:00Z") }).fermer();

  ouvrirCoeur({
    dossierDonnees: dossier,
    horloge: horloge("2027-03-01T09:00:00Z"),
    migrations: [...migrations, nouvelleMigration],
  }).fermer();

  expect(copies()).toEqual([`cabinet-v${migrations.length}-2027-03-01T09-00-00-000Z.db`]);

  // La copie, remise à la place d'une base, s'ouvre avec l'ancienne version.
  const ailleurs = join(dossier, "restauree");
  ouvrirCoeur({ dossierDonnees: ailleurs, horloge: horloge("2027-04-01T09:00:00Z") }).fermer();
  copyFileSync(join(dossier, "copies", copies()[0]!), join(ailleurs, "cabinet.db"));
  const coeur = ouvrirCoeur({ dossierDonnees: ailleurs, horloge: horloge("2027-04-01T09:00:00Z") });
  expect(coeur.accueil()).toEqual({ miseEnService: "2026-12-11T09:00:00.000Z" });
  coeur.fermer();
});

test("une migration qui échoue laisse la base dans son état précédent", () => {
  const options = { dossierDonnees: dossier, horloge: horloge("2026-12-11T09:00:00Z") };
  ouvrirCoeur(options).fermer();

  expect(() =>
    ouvrirCoeur({ ...options, migrations: [...migrations, `${nouvelleMigration}; CECI N'EST PAS DU SQL`] }),
  ).toThrow();

  // La table de la migration avortée n'existe pas : la rejouer correctement réussit.
  ouvrirCoeur({ ...options, migrations: [...migrations, nouvelleMigration] }).fermer();
});

test("une base créée par une version plus récente est refusée", () => {
  const options = { dossierDonnees: dossier, horloge: horloge("2026-12-11T09:00:00Z") };
  ouvrirCoeur({ ...options, migrations: [...migrations, nouvelleMigration] }).fermer();

  expect(() => ouvrirCoeur(options)).toThrow("version plus récente");
});

test("une base de la version 0.1.0 est mise à niveau et accepte des patients", () => {
  const options = { dossierDonnees: dossier, horloge: horloge("2026-12-11T09:00:00Z") };
  ouvrirCoeur({ ...options, migrations: migrations.slice(0, 1) }).fermer();

  const coeur = ouvrirCoeur(options);

  coeur.creerCode("1234");
  expect(coeur.creerPatient({ nom: "Durand", prenom: "Camille" }).nom).toBe("Durand");
  expect(coeur.accueil()).toEqual({ miseEnService: "2026-12-11T09:00:00.000Z" });
  coeur.fermer();
});
