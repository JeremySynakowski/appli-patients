import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach } from "vitest";
import { ouvrirCoeur, type Coeur } from "../src/coeur";
import { migrations } from "../src/coeur/migrations";

const aNettoyer: Array<() => void> = [];
afterEach(() => {
  while (aNettoyer.length) aNettoyer.pop()!();
});

/** Un premier lancement : base neuve, aucun code. `rouvrir` simule une relance. */
export function coeurSansCode(aujourdhui = "2026-12-11T09:00:00Z") {
  const dossier = mkdtempSync(join(tmpdir(), "appli-patients-"));
  let ouvert: Coeur | undefined;
  function rouvrir(date = aujourdhui): Coeur {
    ouvert?.fermer();
    ouvert = ouvrirCoeur({ dossierDonnees: dossier, horloge: () => new Date(date) });
    return ouvert;
  }
  aNettoyer.push(() => {
    ouvert?.fermer();
    rmSync(dossier, { recursive: true, force: true });
  });
  return { coeur: rouvrir(), rouvrir, dossier };
}

/** Un cœur déjà déverrouillé sur une base neuve. Données toujours fictives. */
export function coeurNeuf(aujourdhui?: string): Coeur {
  const { coeur } = coeurSansCode(aujourdhui);
  coeur.creerCode("1234");
  return coeur;
}

/**
 * Un cabinet installé avec une version précédente (les `version` premières migrations),
 * rempli par `donnees`, puis ouvert avec la version actuelle et déverrouillé.
 */
export function coeurAncien(donnees: string, version = 8): Coeur {
  const dossier = mkdtempSync(join(tmpdir(), "appli-patients-"));
  const ancienne = new DatabaseSync(join(dossier, "cabinet.db"));
  for (const migration of migrations.slice(0, version)) ancienne.exec(migration);
  ancienne.exec(`PRAGMA user_version = ${version}`);
  ancienne.exec(donnees);
  ancienne.close();
  let coeur: Coeur | undefined;
  aNettoyer.push(() => {
    coeur?.fermer();
    rmSync(dossier, { recursive: true, force: true });
  });
  coeur = ouvrirCoeur({ dossierDonnees: dossier, horloge: () => new Date("2026-12-11T09:00:00Z") });
  if (coeur.etatAcces() === "a_creer") coeur.creerCode("1234");
  return coeur;
}
