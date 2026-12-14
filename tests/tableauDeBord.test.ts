import { expect, test } from "vitest";
import { coeurSansCode } from "./aide";

const praticien = {
  nom: "Dominique Exemple",
  adresse: "1 place Fictive",
  codePostal: "69001",
  ville: "Lyon",
  siret: "",
  numeroProfessionnel: "RPPS 10000000000",
  tarifCentimes: 6000,
};

/** Un cabinet fictif au 14 décembre 2026. */
function cabinet() {
  const { coeur } = coeurSansCode("2026-12-14T09:00:00Z");
  coeur.creerCode("1234");
  coeur.enregistrerPraticien(praticien);
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  const durand = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const martin = coeur.creerPatient({ nom: "Martin", prenom: "Paul" });
  const enRemplacant = () => {
    coeur.deconnecter();
    coeur.deverrouiller("5678", remplacant.id);
  };
  return { coeur, durand: durand.id, martin: martin.id, enRemplacant };
}

test("un cabinet vide : des zéros et des listes vides", () => {
  const { coeur } = cabinet();

  expect(coeur.tableauDeBord()).toEqual({
    seancesDuMois: 0,
    seancesMoisPrecedent: 0,
    encaisseDuMoisCentimes: 0,
    derniersPatients: [],
  });
});

test("les séances du mois sont comptées avec celles du mois précédent, sur les bonnes dates", () => {
  const { coeur, durand } = cabinet();
  for (const date of ["2026-12-01", "2026-12-14", "2026-11-30", "2026-11-02", "2026-10-31", "2025-12-05"]) {
    coeur.creerSeance(durand, { date, motif: "Suivi" });
  }

  expect(coeur.tableauDeBord()).toMatchObject({ seancesDuMois: 2, seancesMoisPrecedent: 2 });
});

test("l'encaissé du mois suit la date d'émission : les factures sont réglées à l'émission", () => {
  const { coeur, durand, martin } = cabinet();
  const a = coeur.creerSeance(durand, { date: "2026-09-01", motif: "A" });
  const b = coeur.creerSeance(martin, { date: "2026-12-10", motif: "B" });
  coeur.emettreFacture(a.id, { reglement: "carte", montantCentimes: 6000 });
  coeur.emettreFacture(b.id, { reglement: "cheque", montantCentimes: 5500 });
  coeur.annulerFacture(coeur.emettreFacture(coeur.creerSeance(durand, { date: "2026-12-11", motif: "C" }).id, { reglement: "carte", montantCentimes: 7000 }).id);

  const tableau = coeur.tableauDeBord();

  expect(tableau.encaisseDuMoisCentimes).toBe(11500);
  expect(tableau).not.toHaveProperty("facturesEnAttente");
  expect(tableau).not.toHaveProperty("impayes");
});

test("les derniers patients vus : le plus récent d'abord, sans doublon, cinq au plus", () => {
  const { coeur, durand, martin } = cabinet();
  coeur.creerSeance(durand, { date: "2026-12-01", motif: "A" });
  coeur.creerSeance(martin, { date: "2026-12-05", motif: "B" });
  coeur.creerSeance(durand, { date: "2026-12-10", motif: "C" });
  for (let i = 0; i < 5; i++) {
    const { id } = coeur.creerPatient({ nom: `Test${i}`, prenom: "Alex" });
    coeur.creerSeance(id, { date: `2026-11-0${i + 1}`, motif: "D" });
  }

  const derniers = coeur.tableauDeBord().derniersPatients;

  expect(derniers).toHaveLength(5);
  expect(derniers.slice(0, 2).map((p) => [p.nom, p.derniereSeance])).toEqual([
    ["Durand", "2026-12-10"],
    ["Martin", "2026-12-05"],
  ]);
});

test("la répartition des patients compte par tranche d'âge et par sexe, sans les archivés", () => {
  const { coeur, martin } = cabinet();
  coeur.creerPatient({ nom: "Petit", prenom: "Lou", dateNaissance: "2025-01-10", sexe: "F" });
  coeur.creerPatient({ nom: "Roux", prenom: "Eli", dateNaissance: "1990-05-05", sexe: "M" });
  coeur.creerPatient({ nom: "Blanc", prenom: "Noa", dateNaissance: "1990-12-15" });
  coeur.creerPatient({ nom: "Vieux", prenom: "Ani", dateNaissance: "1940-01-01", sexe: "F" });
  coeur.archiverPatient(martin);

  const r = coeur.repartitionPatients();

  expect(r.tranches.find((t) => t.tranche === "0-5 ans")).toMatchObject({ femmes: 1, hommes: 0 });
  // Né le 15 décembre 1990 : 35 ans le 14 décembre 2026.
  expect(r.tranches.find((t) => t.tranche === "20-40 ans")).toMatchObject({ hommes: 1, indetermine: 1 });
  expect(r.tranches.find((t) => t.tranche === "Plus de 60 ans")).toMatchObject({ femmes: 1 });
  // Durand (sans date) est « non renseigné » ; Martin, archivé, n'est pas compté.
  expect(r.tranches.find((t) => t.tranche === "Non renseigné")).toMatchObject({ indetermine: 1 });
  expect(r).toMatchObject({ femmes: 2, hommes: 1, indetermine: 2 });
});

test("un remplaçant ne voit dans la répartition que les patients qu'il a suivis", () => {
  const { coeur, martin, enRemplacant } = cabinet();
  enRemplacant();
  coeur.creerSeance(martin, { date: "2026-12-09", motif: "Remplaçant" });

  const r = coeur.repartitionPatients();

  expect(r.femmes + r.hommes + r.indetermine).toBe(1);
});

test("un remplaçant ne voit que ses séances et ses patients, et aucun chiffre d'argent", () => {
  const { coeur, durand, martin, enRemplacant } = cabinet();
  const siennes = coeur.creerSeance(durand, { date: "2026-12-03", motif: "Titulaire" });
  coeur.emettreFacture(siennes.id, { reglement: "carte", montantCentimes: 6000 });
  enRemplacant();
  coeur.creerSeance(martin, { date: "2026-12-09", motif: "Remplaçant" });

  const tableau = coeur.tableauDeBord();

  expect(tableau).toEqual({
    seancesDuMois: 1,
    seancesMoisPrecedent: 0,
    encaisseDuMoisCentimes: null,
    derniersPatients: [{ id: martin, nom: "Martin", prenom: "Paul", derniereSeance: "2026-12-09" }],
  });
});

test("rien sans le code", () => {
  const { coeur } = cabinet();
  coeur.deconnecter();

  expect(() => coeur.tableauDeBord()).toThrow();
});
