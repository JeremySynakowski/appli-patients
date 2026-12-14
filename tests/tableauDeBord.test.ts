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
  const [cardio] = coeur.listerAppareils();
  const enRemplacant = () => {
    coeur.deconnecter();
    coeur.deverrouiller("5678", remplacant.id);
  };
  return { coeur, durand: durand.id, martin: martin.id, cardio: cardio!, enRemplacant };
}

test("un cabinet vide : des zéros et des listes vides", () => {
  const { coeur } = cabinet();

  expect(coeur.tableauDeBord()).toEqual({
    seancesDuMois: 0,
    seancesMoisPrecedent: 0,
    encaisseDuMoisCentimes: 0,
    facturesEnAttente: 0,
    impayes: [],
    derniersPatients: [],
    nombreAlertes: 0,
    alertes: [],
  });
});

test("les séances du mois sont comptées avec celles du mois précédent, sur les bonnes dates", () => {
  const { coeur, durand } = cabinet();
  for (const date of ["2026-12-01", "2026-12-14", "2026-11-30", "2026-11-02", "2026-10-31", "2025-12-05"]) {
    coeur.creerSeance(durand, { date, motif: "Suivi" });
  }

  expect(coeur.tableauDeBord()).toMatchObject({ seancesDuMois: 2, seancesMoisPrecedent: 2 });
});

test("l'encaissé du mois suit la date du règlement, les factures en attente et les impayés les plus anciens", () => {
  const { coeur, durand, martin } = cabinet();
  const ancienne = coeur.creerSeance(durand, { date: "2026-09-01", motif: "A" });
  const reglee = coeur.creerSeance(durand, { date: "2026-12-02", motif: "B" });
  const recente = coeur.creerSeance(martin, { date: "2026-12-10", motif: "C" });
  const f1 = coeur.emettreFacture(ancienne.id, { montantCentimes: 6000 });
  const f2 = coeur.emettreFacture(reglee.id, { montantCentimes: 5500 });
  const f3 = coeur.emettreFacture(recente.id, { montantCentimes: 7000 });
  coeur.enregistrerReglement(f2.id, { date: "2026-12-05", mode: "carte" });

  const tableau = coeur.tableauDeBord();

  expect(tableau.encaisseDuMoisCentimes).toBe(5500);
  expect(tableau.facturesEnAttente).toBe(2);
  expect(tableau.impayes!.map((i) => i.numero)).toEqual([f1.numero, f3.numero]);
  expect(tableau.impayes![0]).toEqual({
    id: f1.id,
    numero: f1.numero,
    patient: "Camille Durand",
    dateEmission: f1.dateEmission,
    montantCentimes: 6000,
  });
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

test("les alertes actives disparaissent quand on les lève ; un patient archivé n'en montre pas", () => {
  const { coeur, durand, martin, cardio } = cabinet();
  const seance = coeur.creerSeance(durand, { date: "2026-12-01", motif: "A", bilan: { [cardio.id]: { note: "Souffle", alerte: true } } });
  coeur.creerSeance(martin, { date: "2026-12-02", motif: "B", bilan: { [cardio.id]: { alerte: true } } });

  expect(coeur.tableauDeBord().nombreAlertes).toBe(2);
  expect(coeur.tableauDeBord().alertes[0]).toMatchObject({ patient: "Paul Martin", appareil: "Cardio-vasculaire" });

  coeur.leverAlerte(seance.id, cardio.id);
  coeur.archiverPatient(martin);

  expect(coeur.tableauDeBord()).toMatchObject({ nombreAlertes: 0, alertes: [] });
});

test("un remplaçant ne voit que ses séances et ses patients, et aucun chiffre d'argent", () => {
  const { coeur, durand, martin, cardio, enRemplacant } = cabinet();
  const siennes = coeur.creerSeance(durand, { date: "2026-12-03", motif: "Titulaire", bilan: { [cardio.id]: { alerte: true } } });
  coeur.emettreFacture(siennes.id, { montantCentimes: 6000 });
  enRemplacant();
  coeur.creerSeance(martin, { date: "2026-12-09", motif: "Remplaçant", bilan: { [cardio.id]: { note: "Toux", alerte: true } } });

  const tableau = coeur.tableauDeBord();

  expect(tableau).toEqual({
    seancesDuMois: 1,
    seancesMoisPrecedent: 0,
    encaisseDuMoisCentimes: null,
    facturesEnAttente: null,
    impayes: null,
    derniersPatients: [{ id: martin, nom: "Martin", prenom: "Paul", derniereSeance: "2026-12-09" }],
    nombreAlertes: 1,
    alertes: [expect.objectContaining({ patient: "Paul Martin" })],
  });
});

test("rien sans le code", () => {
  const { coeur } = cabinet();
  coeur.deconnecter();

  expect(() => coeur.tableauDeBord()).toThrow();
});
