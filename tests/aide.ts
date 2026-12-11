import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "vitest";
import { ouvrirCoeur, type Coeur } from "../src/coeur";

const aNettoyer: Array<() => void> = [];
afterEach(() => {
  while (aNettoyer.length) aNettoyer.pop()!();
});

/** Un cœur sur une base neuve, avec une date du jour fixée. Données toujours fictives. */
export function coeurNeuf(aujourdhui = "2026-12-11T09:00:00Z"): Coeur {
  const dossier = mkdtempSync(join(tmpdir(), "appli-patients-"));
  const coeur = ouvrirCoeur({ dossierDonnees: dossier, horloge: () => new Date(aujourdhui) });
  aNettoyer.push(() => {
    coeur.fermer();
    rmSync(dossier, { recursive: true, force: true });
  });
  return coeur;
}
