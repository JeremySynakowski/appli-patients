import { expect, test } from "vitest";
import { coeurSansCode } from "./aide";

/** Un cabinet fictif au 14 décembre 2026. */
function cabinet() {
  const { coeur } = coeurSansCode("2026-12-14T09:00:00Z");
  coeur.creerCode("1234");
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  const adulte = coeur.creerTypeSeance({ nom: "Adulte", tarifCentimes: 6000 });
  const patient = (nom: string, dateNaissance: string, sexe: "" | "F" | "M") =>
    coeur.creerPatient({ nom, prenom: "Test", dateNaissance, sexe }).id;
  const seance = (patientId: number, date: string, typeId?: number) =>
    coeur.creerSeance(patientId, { date, motif: "Suivi", typeId });
  const enRemplacant = () => {
    coeur.deconnecter();
    coeur.deverrouiller("5678", remplacant.id);
  };
  const enTitulaire = () => {
    coeur.deconnecter();
    coeur.deverrouiller("1234");
  };
  return { coeur, remplacant, adulte, patient, seance, enRemplacant, enTitulaire };
}

const nombres = (lignes: Array<{ tranche: string; nombre: number }>) => Object.fromEntries(lignes.map((l) => [l.tranche, l.nombre]));

test("un patient vu plusieurs fois ne compte qu'une fois, les séances toutes", () => {
  const { coeur, patient, seance } = cabinet();
  const a = patient("Alpha", "1990-01-01", "F");
  const b = patient("Bravo", "1990-01-01", "M");
  seance(a, "2026-05-01");
  seance(a, "2026-05-20");
  seance(b, "2025-01-01"); // hors période

  const s = coeur.statistiques("2026-05-01", "2026-05-31");

  expect(s.patientsVus).toBe(1);
  expect(s.nombreSeances).toBe(2);
});

test("les tranches d'âge suivent l'âge révolu à la dernière séance de la période", () => {
  const { coeur, patient, seance } = cabinet();
  seance(patient("Enfant", "2023-01-01", "F"), "2026-06-01"); // 3 ans
  seance(patient("Limite", "2021-06-01", "M"), "2026-06-01"); // 5 ans pile : 5-20
  seance(patient("Adulte", "1986-12-14", ""), "2026-12-14"); // 40 ans le jour même
  const ancien = patient("Ancien", "1966-06-02", "F");
  seance(ancien, "2026-06-01"); // 59 ans
  seance(ancien, "2026-06-10"); // 60 ans : c'est cette séance qui compte
  seance(patient("Inconnu", "", "M"), "2026-07-01");

  const s = coeur.statistiques("2026-01-01", "2026-12-31");

  expect(nombres(s.parAge)).toEqual({
    "0-5 ans": 1,
    "5-20 ans": 1,
    "20-40 ans": 0,
    "40-60 ans": 1,
    "Plus de 60 ans": 1,
    "Non renseigné": 1,
  });
  expect(s.parSexe).toEqual({ femmes: 2, hommes: 2, nonRenseigne: 1 });
});

test("les séances sont réparties par type, avec « Sans type », du plus fréquent au moins fréquent", () => {
  const { coeur, adulte, patient, seance } = cabinet();
  const p = patient("Alpha", "1990-01-01", "F");
  seance(p, "2026-03-01", adulte.id);
  seance(p, "2026-03-02");
  seance(p, "2026-03-03");

  expect(coeur.statistiques("2026-03-01", "2026-03-31").parType).toEqual([
    { typeId: null, nom: "Sans type", nombre: 2 },
    { typeId: adulte.id, nom: "Adulte", nombre: 1 },
  ]);
});

test("le titulaire filtre par praticien, un remplaçant ne voit que ses séances", () => {
  const { coeur, remplacant, patient, seance, enRemplacant, enTitulaire } = cabinet();
  const p = patient("Alpha", "1990-01-01", "F");
  const q = patient("Bravo", "1990-01-01", "M");
  seance(p, "2026-03-01");
  seance(q, "2026-03-02");
  enRemplacant();
  seance(q, "2026-03-03");

  expect(coeur.statistiques("2026-03-01", "2026-03-31").patientsVus).toBe(1);
  expect(() => coeur.statistiques("2026-03-01", "2026-03-31", 1)).toThrow("vos propres séances");
  enTitulaire();
  expect(coeur.statistiques("2026-03-01", "2026-03-31").nombreSeances).toBe(3);
  expect(coeur.statistiques("2026-03-01", "2026-03-31", remplacant.id).nombreSeances).toBe(1);
  expect(coeur.statistiques("2026-03-01", "2026-03-31", 1).patientsVus).toBe(2);
});

test("période invalide refusée, aucun montant ni nom dans la réponse, rien sans le code", () => {
  const { coeur, patient, seance } = cabinet();
  seance(patient("Secret", "1990-01-01", "F"), "2026-03-01");

  expect(() => coeur.statistiques("2026-03-31", "2026-03-01")).toThrow("période");
  expect(JSON.stringify(coeur.statistiques("2026-01-01", "2026-12-31"))).not.toMatch(/secret|euro|centimes|montant/i);
  coeur.deconnecter();
  expect(() => coeur.statistiques("2026-01-01", "2026-12-31")).toThrow();
});
