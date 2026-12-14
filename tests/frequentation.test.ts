import { expect, test } from "vitest";
import type { Coeur } from "../src/coeur";
import { coeurSansCode } from "./aide";

/** Un cabinet fictif, au 14 décembre 2026 : le mois dernier est novembre. */
function cabinet() {
  const { coeur, rouvrir } = coeurSansCode("2026-12-14T09:00:00Z");
  coeur.creerCode("1234");
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const seances = (compte: Coeur, dates: string[]) => {
    for (const date of dates) compte.creerSeance(patientId, { date, motif: "Suivi" });
  };
  const enRemplacant = () => {
    coeur.deconnecter();
    coeur.deverrouiller("5678", remplacant.id);
    return coeur;
  };
  const enTitulaire = () => {
    coeur.deconnecter();
    coeur.deverrouiller("1234");
    return coeur;
  };
  return { coeur, rouvrir, remplacant, seances, enRemplacant, enTitulaire };
}

test("le mois dernier est comparé au même mois de l'année précédente", () => {
  const { coeur, seances } = cabinet();
  seances(coeur, ["2026-11-02", "2026-11-30", "2026-11-15", "2026-12-01", "2025-11-10"]);

  expect(coeur.frequentation().moisDernier).toEqual({
    annee: 2026,
    mois: 11,
    nombre: 3,
    memeMoisAnneePrecedente: 1,
    ecart: 2,
  });
});

test("un écart négatif quand il y a eu moins de séances", () => {
  const { coeur, seances } = cabinet();
  seances(coeur, ["2025-11-01", "2025-11-02", "2026-11-01"]);

  expect(coeur.frequentation().moisDernier.ecart).toBe(-1);
});

test("en janvier, le mois dernier est décembre de l'année précédente", () => {
  const { coeur, rouvrir, seances } = cabinet();
  seances(coeur, ["2026-12-05", "2025-12-05", "2025-12-06"]);
  const janvier = rouvrir("2027-01-10T09:00:00Z");
  janvier.deverrouiller("1234");

  expect(janvier.frequentation().moisDernier).toMatchObject({
    annee: 2026,
    mois: 12,
    nombre: 1,
    memeMoisAnneePrecedente: 2,
  });
});

test("la courbe de l'année en cours s'arrête au mois courant, les années comparées vont jusqu'à décembre", () => {
  const { coeur, seances } = cabinet();
  seances(coeur, ["2026-01-05", "2026-01-06", "2026-12-01", "2025-03-01", "2024-12-24"]);

  const { courbes, anneesDisponibles } = coeur.frequentation(null, [2025, 2024]);

  expect(courbes.map((c) => c.annee)).toEqual([2026, 2025, 2024]);
  expect(courbes[0]!.mois).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  expect(courbes[1]!.mois[2]).toBe(1);
  expect(courbes[2]!.mois[11]).toBe(1);
  expect(anneesDisponibles).toEqual([2025, 2024]);
});

test("sans année comparée, seule l'année en cours est tracée ; une année future est refusée", () => {
  const { coeur } = cabinet();

  expect(coeur.frequentation().courbes.map((c) => c.annee)).toEqual([2026]);
  expect(() => coeur.frequentation(null, [2026])).toThrow("antérieure");
});

test("le titulaire voit tout le cabinet, ou un seul praticien", () => {
  const { coeur, remplacant, seances, enRemplacant, enTitulaire } = cabinet();
  seances(coeur, ["2026-11-01", "2026-11-02"]);
  seances(enRemplacant(), ["2026-11-03"]);
  enTitulaire();

  expect(coeur.frequentation().moisDernier.nombre).toBe(3);
  expect(coeur.frequentation(remplacant.id).moisDernier.nombre).toBe(1);
  expect(coeur.frequentation(1).moisDernier.nombre).toBe(2);
  expect(() => coeur.frequentation(999)).toThrow();
});

test("un remplaçant ne voit que ses séances", () => {
  const { coeur, remplacant, seances, enRemplacant, enTitulaire } = cabinet();
  seances(coeur, ["2026-11-01", "2026-11-02"]);
  seances(enRemplacant(), ["2026-11-03"]);

  expect(coeur.frequentation().moisDernier.nombre).toBe(1);
  expect(coeur.frequentation(remplacant.id).moisDernier.nombre).toBe(1);
  expect(() => coeur.frequentation(1)).toThrow("vos propres séances");
  enTitulaire();
});

test("rien sans le code, et aucun montant dans la réponse", () => {
  const { coeur, seances } = cabinet();
  seances(coeur, ["2026-11-01"]);
  expect(JSON.stringify(coeur.frequentation())).not.toMatch(/euro|centimes|montant/i);

  coeur.deconnecter();
  expect(() => coeur.frequentation()).toThrow();
});

test("le mois en cours est comparé au même mois de l'année précédente", () => {
  const { coeur, seances } = cabinet();
  seances(coeur, ["2026-12-01", "2026-12-14", "2026-11-30", "2025-12-03", "2025-12-20", "2025-12-31", "2025-11-10"]);

  expect(coeur.frequentation().moisEnCours).toEqual({
    annee: 2026,
    mois: 12,
    nombre: 2,
    memeMoisAnneePrecedente: 3,
    ecart: -1,
  });
});

test("le mois en cours d'un remplaçant ne compte que ses séances", () => {
  const { coeur, seances, enRemplacant, enTitulaire } = cabinet();
  seances(coeur, ["2026-12-02", "2026-12-03"]);
  seances(enRemplacant(), ["2026-12-04"]);

  expect(coeur.frequentation().moisEnCours.nombre).toBe(1);
  expect(enTitulaire().frequentation().moisEnCours.nombre).toBe(3);
});
