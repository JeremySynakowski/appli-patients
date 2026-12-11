import { expect, test } from "vitest";
import { coeurNeuf } from "./aide";

function cabinet() {
  const coeur = coeurNeuf();
  for (const [nom, prenom] of [["Lefèvre", "Zoé"], ["Durand", "Hélène"], ["Martin", "Paul"], ["Le Gall", "Anne-Marie"]]) {
    coeur.creerPatient({ nom: nom!, prenom: prenom! });
  }
  return (recherche: string) => coeur.listerPatients(recherche).map((p) => p.nom);
}

test.each([
  ["une partie du nom", "ura", ["Durand"]],
  ["une partie du prénom", "pau", ["Martin"]],
  ["sans les accents", "lefevre", ["Lefèvre"]],
  ["avec des majuscules et des accents en trop", "PÀUL", ["Martin"]],
  ["prénom puis nom", "helene dur", ["Durand"]],
  ["nom puis prénom", "durand hel", ["Durand"]],
  ["un nom composé", "le gall", ["Le Gall"]],
])("on retrouve un patient avec %s", (_cas, recherche, attendu) => {
  expect(cabinet()(recherche)).toEqual(attendu);
});

test("une recherche vide donne toute la liste, dans l'ordre alphabétique", () => {
  expect(cabinet()("   ")).toEqual(["Durand", "Le Gall", "Lefèvre", "Martin"]);
});

test("une recherche sans correspondance donne une liste vide", () => {
  expect(cabinet()("xyz")).toEqual([]);
});
