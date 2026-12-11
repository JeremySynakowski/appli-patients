import { expect, test } from "vitest";
import { coeurNeuf, coeurSansCode } from "./aide";

const adresse = { adresse: "3 rue des Lilas", codePostal: "69002", ville: "Lyon" };
const praticien = {
  nom: "Dominique Exemple",
  ...adresse,
  siret: "12345678900012",
  numeroProfessionnel: "RPPS 10000000000",
  tarifCentimes: 6000,
};

function cabinet() {
  const coeur = coeurNeuf("2026-12-11T09:00:00Z");
  coeur.enregistrerPraticien(praticien);
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const { id: seanceId } = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi" });
  const facturer = (montantCentimes = 6000) => coeur.emettreFacture(seanceId, { montantCentimes, ...adresse });
  return { coeur, patientId, seanceId, facturer };
}

test("l'avoir reprend la facture en négatif, la référence et prend le numéro suivant", () => {
  const { coeur, patientId, seanceId, facturer } = cabinet();
  const facture = facturer();

  const avoir = coeur.annulerFacture(facture.id);

  expect(avoir).toEqual({
    ...facture,
    id: avoir.id,
    numero: "2026-0002",
    libelle: "Annulation de la facture 2026-0001 : Séance d'ostéopathie du 10 décembre 2026",
    montantCentimes: -6000,
    patientId,
    seanceId,
    annule: { id: facture.id, numero: "2026-0001" },
    annuleePar: null,
  });
});

test("la facture annulée reste inchangée, et indique l'avoir qui l'annule", () => {
  const { coeur, facturer } = cabinet();
  const facture = facturer();

  const avoir = coeur.annulerFacture(facture.id);

  expect(coeur.lireFacture(facture.id)).toEqual({ ...facture, annuleePar: { id: avoir.id, numero: "2026-0002" } });
  expect(coeur.listerFactures().map((f) => f.numero)).toEqual(["2026-0002", "2026-0001"]);
});

test("l'avoir garde l'identité figée dans la facture, même si les réglages ont changé", () => {
  const { coeur, facturer } = cabinet();
  const facture = facturer();
  coeur.enregistrerPraticien({ ...praticien, nom: "Nouveau Cabinet" });

  expect(coeur.annulerFacture(facture.id).praticien.nom).toBe("Dominique Exemple");
});

test("une facture ne s'annule qu'une fois, et un avoir ne s'annule pas", () => {
  const { coeur, facturer } = cabinet();
  const facture = facturer();
  const avoir = coeur.annulerFacture(facture.id);

  expect(() => coeur.annulerFacture(facture.id)).toThrow("Cette facture a déjà été annulée.");
  expect(() => coeur.annulerFacture(avoir.id)).toThrow("Une annulation ne peut pas être annulée.");
  expect(() => coeur.annulerFacture(999)).toThrow("Facture introuvable.");
  expect(coeur.listerFactures()).toHaveLength(2);
});

test("après un avoir, la séance peut être refacturée, une seule fois", () => {
  const { coeur, facturer } = cabinet();
  coeur.annulerFacture(facturer().id);

  const corrigee = facturer(5000);

  expect(corrigee.numero).toBe("2026-0003");
  expect(() => facturer()).toThrow("déjà été facturée");
});

test("après un avoir, la séance peut être supprimée ; les deux documents restent", () => {
  const { coeur, patientId, seanceId, facturer } = cabinet();
  coeur.annulerFacture(facturer().id);

  coeur.supprimerSeance(seanceId);

  expect(coeur.listerSeances(patientId)).toEqual([]);
  expect(coeur.listerFactures().map((f) => f.montantCentimes)).toEqual([-6000, 6000]);
});

test("une séance refacturée ne peut de nouveau plus être supprimée", () => {
  const { coeur, seanceId, facturer } = cabinet();
  coeur.annulerFacture(facturer().id);
  facturer();

  expect(() => coeur.supprimerSeance(seanceId)).toThrow("ne peut pas être supprimée");
});

test("on ne peut pas émettre d'avoir sur une application verrouillée", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("1234");

  expect(() => rouvrir().annulerFacture(1)).toThrow("Application verrouillée.");
});
