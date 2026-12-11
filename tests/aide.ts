import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "vitest";
import { ouvrirCoeur, type Coeur } from "../src/coeur";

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
