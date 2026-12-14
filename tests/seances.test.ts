import { expect, test } from "vitest";
import { coeurNeuf } from "./aide";

function cabinet() {
  const coeur = coeurNeuf();
  const patient = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  return { coeur, patientId: patient.id };
}

test("une séance ajoutée apparaît dans l'historique du patient", () => {
  const { coeur, patientId } = cabinet();
  const saisie = { date: "2026-12-10", motif: "Lombalgie", compteRendu: "Mobilisation L4-L5.\nRevoir dans un mois." };

  const { id } = coeur.creerSeance(patientId, saisie);

  expect(coeur.listerSeances(patientId)).toEqual([{ id, patientId, praticienId: 1, praticienNom: "Titulaire", typeId: null, typeNom: "", heure: "", evaAvant: null, evaApres: null, importante: false, gratuite: false, motifGratuite: "", personnalises: {}, ...saisie }]);
});

test("l'historique va de la plus récente à la plus ancienne", () => {
  const { coeur, patientId } = cabinet();
  for (const date of ["2026-03-01", "2026-12-01", "2025-07-15"]) {
    coeur.creerSeance(patientId, { date, motif: "Suivi" });
  }

  expect(coeur.listerSeances(patientId).map((s) => s.date)).toEqual(["2026-12-01", "2026-03-01", "2025-07-15"]);
});

test("chaque patient a son propre historique", () => {
  const { coeur, patientId } = cabinet();
  const autre = coeur.creerPatient({ nom: "Martin", prenom: "Paul" });
  coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Lombalgie" });

  expect(coeur.listerSeances(autre.id)).toEqual([]);
});

test("une séance est modifiable", () => {
  const { coeur, patientId } = cabinet();
  const seance = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Lombalgie" });

  coeur.modifierSeance(seance.id, { ...seance, compteRendu: "Nette amélioration." });

  expect(coeur.listerSeances(patientId)[0]?.compteRendu).toBe("Nette amélioration.");
});

test("une séance saisie par erreur peut être supprimée, sans toucher aux autres", () => {
  const { coeur, patientId } = cabinet();
  const gardee = coeur.creerSeance(patientId, { date: "2026-12-01", motif: "Suivi" });
  const erreur = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Erreur" });

  coeur.supprimerSeance(erreur.id);

  expect(coeur.listerSeances(patientId)).toEqual([gardee]);
});

test.each([
  [{ date: "", motif: "Suivi" }, "La date de la séance n'est pas valide."],
  [{ date: "2026-02-30", motif: "Suivi" }, "La date de la séance n'est pas valide."],
  [{ date: "2026-12-10", motif: "  " }, "Le motif est obligatoire."],
])("la séance %o est refusée", (saisie, message) => {
  const { coeur, patientId } = cabinet();

  expect(() => coeur.creerSeance(patientId, saisie)).toThrow(message);
  expect(coeur.listerSeances(patientId)).toEqual([]);
});

test("on ne peut pas agir sur un patient ou une séance qui n'existe pas", () => {
  const { coeur } = cabinet();
  const saisie = { date: "2026-12-10", motif: "Suivi" };

  expect(() => coeur.creerSeance(99, saisie)).toThrow("Patient introuvable.");
  expect(() => coeur.modifierSeance(99, saisie)).toThrow("Séance introuvable.");
  expect(() => coeur.supprimerSeance(99)).toThrow("Séance introuvable.");
});

test("l'heure, l'EVA avant et après et l'importance d'une séance sont enregistrées", () => {
  const { coeur, patientId } = cabinet();
  const saisie = { date: "2026-12-10", motif: "Lombalgie", heure: "14:30", evaAvant: 7, evaApres: 0, importante: true };

  const { id } = coeur.creerSeance(patientId, saisie);

  expect(coeur.listerSeances(patientId)[0]).toMatchObject(saisie);
  coeur.modifierSeance(id, { ...saisie, evaApres: 10, importante: false });
  expect(coeur.listerSeances(patientId)[0]).toMatchObject({ evaApres: 10, importante: false });
});

test("tous trois sont facultatifs", () => {
  const { coeur, patientId } = cabinet();

  expect(coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi" })).toMatchObject({
    heure: "",
    evaAvant: null,
    evaApres: null,
    importante: false,
  });
});

test.each([
  [{ evaAvant: 11 }, "L'EVA va de 0 à 10."],
  [{ evaApres: -1 }, "L'EVA va de 0 à 10."],
  [{ evaAvant: 2.5 }, "L'EVA va de 0 à 10."],
  [{ heure: "24:00" }, "L'heure de la séance n'est pas valide."],
  [{ heure: "9h" }, "L'heure de la séance n'est pas valide."],
])("la mesure %o est refusée", (mesure, message) => {
  const { coeur, patientId } = cabinet();

  expect(() => coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi", ...mesure })).toThrow(message);
});

test("deux séances du même jour se suivent selon leur heure", () => {
  const { coeur, patientId } = cabinet();
  for (const heure of ["16:00", "09:15"]) coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi", heure });

  expect(coeur.listerSeances(patientId).map((s) => s.heure)).toEqual(["16:00", "09:15"]);
});
