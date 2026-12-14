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

function cabinetVu() {
  const coeur = coeurNeuf("2026-12-11T09:00:00Z");
  const creer = (nom: string, dateNaissance = "") => coeur.creerPatient({ nom, prenom: "Test", dateNaissance }).id;
  const ancien = creer("Ancien", "1960-05-01");
  const recent = creer("Recent", "2015-02-02");
  const jamais = creer("Jamais", "1990-01-01");
  const sansAge = creer("SansAge");
  coeur.creerSeance(ancien, { date: "2026-01-10", motif: "A" });
  coeur.creerSeance(ancien, { date: "2026-03-10", motif: "B" });
  coeur.creerSeance(recent, { date: "2026-12-01", motif: "C" });
  return { coeur, ancien, recent, jamais, sansAge, noms: (tri?: "nom" | "derniereSeance" | "age") => coeur.resumesPatients("", false, tri).map((p) => p.nom) };
}

test("la liste dit quand chaque patient a été vu pour la dernière fois, et combien de fois", () => {
  const { coeur, ancien, jamais } = cabinetVu();
  const lignes = coeur.resumesPatients();
  expect(lignes.find((p) => p.id === ancien)).toMatchObject({ derniereSeance: "2026-03-10", nombreSeances: 2 });
  expect(lignes.find((p) => p.id === jamais)).toMatchObject({ derniereSeance: "", nombreSeances: 0 });
});

test("par défaut la liste est alphabétique ; on peut trier par dernière séance, la plus récente d'abord", () => {
  const { noms } = cabinetVu();
  expect(noms()).toEqual(["Ancien", "Jamais", "Recent", "SansAge"]);
  expect(noms("derniereSeance")).toEqual(["Recent", "Ancien", "Jamais", "SansAge"]);
});

test("trié par âge, le plus jeune vient d'abord et ceux sans date de naissance en dernier", () => {
  expect(cabinetVu().noms("age")).toEqual(["Recent", "Jamais", "Ancien", "SansAge"]);
});

test("la liste résumée respecte la recherche et les archives", () => {
  const { coeur, ancien } = cabinetVu();
  expect(coeur.resumesPatients("anc").map((p) => p.nom)).toEqual(["Ancien"]);
  coeur.archiverPatient(ancien);
  expect(coeur.resumesPatients().map((p) => p.nom)).not.toContain("Ancien");
  expect(coeur.resumesPatients("", true).map((p) => p.nom)).toEqual(["Ancien"]);
});

test("un tri inconnu est refusé", () => {
  expect(() => cabinetVu().coeur.resumesPatients("", false, "couleur" as never)).toThrow("Tri inconnu.");
});
