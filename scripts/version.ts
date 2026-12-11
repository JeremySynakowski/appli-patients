/**
 * Numéro de la prochaine version, d'après les titres des PR fusionnées depuis la
 * dernière. Lancé par le workflow de version : affiche le numéro, ou rien s'il
 * n'y a rien à publier.
 */
import { execFileSync } from "node:child_process";

const titreDeCorrectif = /^(correctif|correction|fix)\b/i;

export function prochaineVersion(derniere: string | null, titres: string[]): string | null {
  if (titres.length === 0) return null;
  if (derniere === null) return "0.1.0";
  const [majeure = 0, mineure = 0, correctif = 0] = derniere.split(".").map(Number);
  return titres.every((titre) => titreDeCorrectif.test(titre))
    ? `${majeure}.${mineure}.${correctif + 1}`
    : `${majeure}.${mineure + 1}.0`;
}

function git(...arguments_: string[]): string[] {
  return execFileSync("git", arguments_, { encoding: "utf8" }).split("\n").filter(Boolean);
}

if (import.meta.main) {
  const [etiquette] = git("tag", "--list", "v*.*.*", "--sort=-v:refname");
  const titres = git("log", "--first-parent", "--format=%s", etiquette ? `${etiquette}..HEAD` : "HEAD");
  console.log(prochaineVersion(etiquette?.slice(1) ?? null, titres) ?? "");
}
