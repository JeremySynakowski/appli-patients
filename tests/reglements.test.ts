import { expect, test } from "vitest";
import type { ModeReglement } from "../src/coeur";
import { coeurSansCode } from "./aide";

const adresse = { adresse: "3 rue des Lilas", codePostal: "69002", ville: "Lyon" };
const rien = { especes: 0, cheque: 0, carte: 0, virement: 0 };

function cabinet() {
  const { coeur: premier, rouvrir } = coeurSansCode("2026-12-11T09:00:00Z");
  premier.creerCode("1234");
  premier.enregistrerPraticien({
    nom: "Dominique Exemple",
    ...adresse,
    siret: "",
    numeroProfessionnel: "RPPS 10000000000",
    tarifCentimes: 6000,
  });
  const { id: patientId } = premier.creerPatient({ nom: "Durand", prenom: "Camille" });
  let coeur = premier;
  const facturer = (montantCentimes = 6000) => {
    const seance = coeur.creerSeance(patientId, { date: "2026-12-01", motif: "Suivi" });
    return coeur.emettreFacture(seance.id, { montantCentimes, ...adresse });
  };
  /** Relance l'application à une autre date. */
  const le = (date: string) => {
    coeur = rouvrir(`${date}T09:00:00Z`);
    coeur.deverrouiller("1234");
    return coeur;
  };
  return { coeur: premier, facturer, le };
}

test("un règlement note la date et le mode sur la facture", () => {
  const { coeur, facturer } = cabinet();
  const facture = facturer();
  expect(facture.reglement).toBeNull();

  coeur.enregistrerReglement(facture.id, { date: "2026-12-10", mode: "cheque" });

  expect(coeur.lireFacture(facture.id)).toEqual({ ...facture, reglement: { date: "2026-12-10", mode: "cheque" } });
});

test.each([
  [{ date: "", mode: "carte" }, "La date du règlement n'est pas valide."],
  [{ date: "2026-12-12", mode: "carte" }, "La date du règlement est dans le futur."],
  [{ date: "2026-12-10", mode: "troc" }, "Choisissez un mode de règlement."],
])("le règlement %o est refusé", (saisie, message) => {
  const { coeur, facturer } = cabinet();
  const facture = facturer();

  expect(() => coeur.enregistrerReglement(facture.id, saisie as { date: string; mode: ModeReglement })).toThrow(message);
  expect(coeur.lireFacture(facture.id).reglement).toBeNull();
});

test("on ne règle pas deux fois, ni une facture annulée, ni un avoir", () => {
  const { coeur, facturer } = cabinet();
  const saisie = { date: "2026-12-11", mode: "carte" } as const;
  const reglee = facturer();
  coeur.enregistrerReglement(reglee.id, saisie);
  const annulee = facturer();
  const avoir = coeur.annulerFacture(annulee.id);

  expect(() => coeur.enregistrerReglement(reglee.id, saisie)).toThrow("déjà réglée");
  expect(() => coeur.enregistrerReglement(annulee.id, saisie)).toThrow("annulée");
  expect(() => coeur.enregistrerReglement(avoir.id, saisie)).toThrow("Un avoir ne se règle pas.");
  expect(() => coeur.enregistrerReglement(999, saisie)).toThrow("Facture introuvable.");
});

test("les factures en attente excluent les réglées, les annulées et les avoirs", () => {
  const { coeur, facturer } = cabinet();
  const attente = facturer();
  coeur.enregistrerReglement(facturer().id, { date: "2026-12-11", mode: "carte" });
  coeur.annulerFacture(facturer().id);

  expect(coeur.facturesEnAttente().map((f) => f.numero)).toEqual([attente.numero]);
});

test("le total encaissé suit la date du règlement, réparti par mode, bornes comprises", () => {
  const { coeur, facturer } = cabinet();
  coeur.enregistrerReglement(facturer(6000).id, { date: "2026-12-01", mode: "especes" });
  coeur.enregistrerReglement(facturer(5000).id, { date: "2026-12-10", mode: "cheque" });
  coeur.enregistrerReglement(facturer(4000).id, { date: "2026-12-10", mode: "cheque" });
  coeur.enregistrerReglement(facturer(7000).id, { date: "2026-11-30", mode: "virement" });
  facturer(9999); // en attente : n'est pas encaissée

  expect(coeur.encaissements("2026-12-01", "2026-12-10")).toEqual({
    totalCentimes: 15000,
    parMode: { ...rien, especes: 6000, cheque: 9000 },
  });
});

test("l'avoir d'une facture réglée déduit son montant à la date de l'avoir", () => {
  const { facturer, le, coeur } = cabinet();
  const facture = facturer(6000);
  coeur.enregistrerReglement(facture.id, { date: "2026-12-11", mode: "carte" });

  const janvier = le("2027-01-15");
  janvier.annulerFacture(facture.id);

  expect(janvier.encaissements("2026-12-01", "2026-12-31").totalCentimes).toBe(6000);
  expect(janvier.encaissements("2027-01-01", "2027-01-31")).toEqual({
    totalCentimes: -6000,
    parMode: { ...rien, carte: -6000 },
  });
});

test("l'avoir d'une facture jamais réglée ne change pas les encaissements", () => {
  const { coeur, facturer } = cabinet();
  coeur.annulerFacture(facturer().id);

  expect(coeur.encaissements("2026-01-01", "2026-12-31")).toEqual({ totalCentimes: 0, parMode: rien });
});

test("une période à l'envers est refusée", () => {
  expect(() => cabinet().coeur.encaissements("2026-12-31", "2026-12-01")).toThrow("période");
});

test("les règlements ne sont pas accessibles quand l'application est verrouillée", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("1234");
  const verrouille = rouvrir();

  expect(() => verrouille.enregistrerReglement(1, { date: "2026-12-11", mode: "carte" })).toThrow("verrouillée");
  expect(() => verrouille.facturesEnAttente()).toThrow("verrouillée");
  expect(() => verrouille.encaissements("2026-01-01", "2026-12-31")).toThrow("verrouillée");
});
