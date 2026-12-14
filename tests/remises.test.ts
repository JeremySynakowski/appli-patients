import { expect, test } from "vitest";
import type { ModeReglement } from "../src/coeur";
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
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  /** Facture une séance et la règle ; rend l'identifiant de la facture. */
  const encaisser = (montantCentimes: number, mode: ModeReglement, date = "2026-12-10") => {
    const seance = coeur.creerSeance(patientId, { date: "2026-12-01", motif: "Lombalgie secrète" });
    const facture = coeur.emettreFacture(seance.id, { montantCentimes });
    coeur.enregistrerReglement(facture.id, { date, mode });
    return facture.id;
  };
  return { coeur, patientId, encaisser };
}

test("seuls les chèques et espèces non remis sont à remettre, du plus ancien au plus récent", () => {
  const { coeur, encaisser } = cabinet();
  const tardif = encaisser(5000, "especes", "2026-12-12");
  const cheque = encaisser(6000, "cheque", "2026-12-10");
  encaisser(4000, "carte");
  encaisser(3000, "virement");
  const facture = coeur.facturesEnAttente(); // une facture non réglée n'y figure pas
  expect(facture).toEqual([]);

  expect(coeur.reglementsARemettre()).toEqual([
    { factureId: cheque, numero: "2026-0002", patient: "Camille Durand", date: "2026-12-10", mode: "cheque", montantCentimes: 6000 },
    { factureId: tardif, numero: "2026-0001", patient: "Camille Durand", date: "2026-12-12", mode: "especes", montantCentimes: 5000 },
  ]);
});

test("une remise marque les règlements choisis, et eux seuls, comme remis", () => {
  const { coeur, encaisser } = cabinet();
  const a = encaisser(6000, "cheque");
  const b = encaisser(5000, "especes");
  const c = encaisser(2000, "cheque");

  const remise = coeur.creerRemise("2026-12-14", [a, b]);

  expect(remise).toMatchObject({
    id: 1,
    date: "2026-12-14",
    nombreCheques: 1,
    chequesCentimes: 6000,
    especesCentimes: 5000,
    totalCentimes: 11000,
  });
  expect(remise.lignes.map((l) => l.factureId).sort()).toEqual([a, b].sort());
  expect(coeur.reglementsARemettre().map((l) => l.factureId)).toEqual([c]);
  expect(coeur.lireRemise(1)).toEqual(remise);
  expect(coeur.listerRemises()).toEqual([remise]);
});

test("un règlement ne peut être remis qu'une fois", () => {
  const { coeur, encaisser } = cabinet();
  const a = encaisser(6000, "cheque");
  coeur.creerRemise("2026-12-14", [a]);

  expect(() => coeur.creerRemise("2026-12-14", [a])).toThrow("pas à remettre");
});

test("carte, virement, facture annulée ou inconnue : refusés, et rien n'est remis", () => {
  const { coeur, encaisser } = cabinet();
  const bon = encaisser(6000, "cheque");
  const carte = encaisser(4000, "carte");
  const annulee = encaisser(5000, "especes");
  coeur.annulerFacture(annulee);

  for (const mauvais of [carte, annulee, 999]) {
    expect(() => coeur.creerRemise("2026-12-14", [bon, mauvais])).toThrow("pas à remettre");
  }
  expect(coeur.listerRemises()).toEqual([]);
  expect(coeur.reglementsARemettre().map((l) => l.factureId)).toEqual([bon]);
});

test("la date doit être valide, passée ou du jour, et postérieure aux règlements", () => {
  const { coeur, encaisser } = cabinet();
  const a = encaisser(6000, "cheque", "2026-12-10");

  expect(() => coeur.creerRemise("demain", [a])).toThrow("date");
  expect(() => coeur.creerRemise("2026-12-15", [a])).toThrow("futur");
  expect(() => coeur.creerRemise("2026-12-09", [a])).toThrow("précéder");
  expect(() => coeur.creerRemise("2026-12-14", [])).toThrow("au moins un");
  expect(coeur.creerRemise("2026-12-10", [a]).totalCentimes).toBe(6000);
});

test("le bordereau garde ce qui a été remis, même si la facture est annulée ensuite", () => {
  const { coeur, encaisser } = cabinet();
  const a = encaisser(6000, "cheque");
  coeur.creerRemise("2026-12-14", [a]);
  coeur.annulerFacture(a);

  expect(coeur.lireRemise(1).totalCentimes).toBe(6000);
});

test("aucune information médicale sur le bordereau", () => {
  const { coeur, encaisser } = cabinet();
  const a = encaisser(6000, "cheque");
  coeur.creerRemise("2026-12-14", [a]);

  expect(JSON.stringify(coeur.lireRemise(1))).not.toMatch(/lombalgie|secrète/i);
});

test("réservé au titulaire", () => {
  const { coeur, encaisser } = cabinet();
  const a = encaisser(6000, "cheque");
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", remplacant.id);

  expect(() => coeur.reglementsARemettre()).toThrow();
  expect(() => coeur.creerRemise("2026-12-14", [a])).toThrow();
  expect(() => coeur.listerRemises()).toThrow();
  expect(() => coeur.lireRemise(1)).toThrow();
});
