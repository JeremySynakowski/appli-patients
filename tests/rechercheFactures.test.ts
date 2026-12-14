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

/** Un cabinet fictif au 14 décembre 2026, avec quatre factures de patients et de dates différents. */
function cabinet() {
  const { coeur } = coeurSansCode("2026-12-14T09:00:00Z");
  coeur.creerCode("1234");
  coeur.enregistrerPraticien(praticien);
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  const durand = coeur.creerPatient({ nom: "Durand", prenom: "Camille" }).id;
  const elise = coeur.creerPatient({ nom: "Éloï", prenom: "Zoé" }).id;
  const emettre = (patientId: number, date: string) =>
    coeur.emettreFacture(coeur.creerSeance(patientId, { date, motif: "Suivi" }).id, { montantCentimes: 6000 });
  const f1 = emettre(durand, "2026-10-01");
  const f2 = emettre(elise, "2026-11-10");
  const f3 = emettre(durand, "2026-12-01");
  coeur.enregistrerReglement(f2.id, { date: "2026-11-12", mode: "carte" });
  const avoir = coeur.annulerFacture(f3.id);
  return { coeur, remplacant, f1, f2, f3, avoir, durand };
}

const numeros = (r: { factures: Array<{ numero: string }> }) => r.factures.map((f) => f.numero);

test("sans critère, toutes les factures, la plus récente d'abord, chacune une seule fois", () => {
  const { coeur, f1, f2, f3, avoir } = cabinet();

  const resultat = coeur.rechercherFactures();

  expect(numeros(resultat)).toEqual([avoir.numero, f3.numero, f2.numero, f1.numero]);
  expect(resultat).toMatchObject({ total: 4, page: 1, pages: 1 });
});

test("filtrer par état : en attente, réglées, annulées (avoirs compris)", () => {
  const { coeur, f1, f2, f3, avoir } = cabinet();

  expect(numeros(coeur.rechercherFactures({ etat: "attente" }))).toEqual([f1.numero]);
  expect(numeros(coeur.rechercherFactures({ etat: "reglees" }))).toEqual([f2.numero]);
  expect(numeros(coeur.rechercherFactures({ etat: "annulees" }))).toEqual([avoir.numero, f3.numero]);
  expect(() => coeur.rechercherFactures({ etat: "autre" as never })).toThrow("État de facture inconnu.");
});

test("filtrer par période d'émission (le 14 décembre), bornes comprises", () => {
  const { coeur } = cabinet();

  expect(coeur.rechercherFactures({ du: "2026-12-14", au: "2026-12-14" }).total).toBe(4);
  expect(coeur.rechercherFactures({ du: "2026-12-15" }).total).toBe(0);
  expect(coeur.rechercherFactures({ au: "2026-12-13" }).total).toBe(0);
  expect(() => coeur.rechercherFactures({ du: "2026-12-02", au: "2026-12-01" })).toThrow("La période n'est pas valide.");
  expect(() => coeur.rechercherFactures({ au: "hier" })).toThrow("La période n'est pas valide.");
});

test("chercher par numéro ou par destinataire, sans tenir compte des accents ni de la casse", () => {
  const { coeur, f1, f2 } = cabinet();

  expect(numeros(coeur.rechercherFactures({ texte: "eloi" }))).toEqual([f2.numero]);
  expect(numeros(coeur.rechercherFactures({ texte: "  DURAND " })).length).toBe(3);
  expect(numeros(coeur.rechercherFactures({ texte: f1.numero }))).toEqual([f1.numero]);
  expect(coeur.rechercherFactures({ texte: "personne" })).toMatchObject({ factures: [], total: 0, page: 1, pages: 1 });
});

test("filtrer par praticien", () => {
  const { coeur, remplacant } = cabinet();

  expect(coeur.rechercherFactures({ praticienId: remplacant.id }).total).toBe(0);
  expect(coeur.rechercherFactures({ praticienId: 1 }).total).toBe(4);
});

test("la pagination découpe sans doublon ni oubli, et ramène une page hors limites à la dernière", () => {
  const { coeur } = cabinet();

  const premiere = coeur.rechercherFactures({ parPage: 3 });
  const seconde = coeur.rechercherFactures({ parPage: 3, page: 2 });

  expect(premiere).toMatchObject({ total: 4, page: 1, pages: 2 });
  expect(premiere.factures).toHaveLength(3);
  expect(seconde.factures).toHaveLength(1);
  expect(new Set([...numeros(premiere), ...numeros(seconde)]).size).toBe(4);
  expect(coeur.rechercherFactures({ parPage: 3, page: 99 }).page).toBe(2);
  expect(coeur.rechercherFactures({ parPage: 3, page: 0 }).page).toBe(1);
  expect(() => coeur.rechercherFactures({ parPage: 0 })).toThrow("Taille de page invalide.");
});

test("seul le titulaire cherche dans les factures, et rien sans le code", () => {
  const { coeur, remplacant } = cabinet();
  coeur.deconnecter();
  expect(() => coeur.rechercherFactures()).toThrow();
  coeur.deverrouiller("5678", remplacant.id);
  expect(() => coeur.rechercherFactures()).toThrow("Réservé au titulaire du cabinet.");
});
