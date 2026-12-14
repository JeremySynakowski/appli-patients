import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { Coeur, ModeReglement } from "../src/coeur";
import { empreinte } from "../src/coeur/codes";
import { coeurAncien, coeurSansCode } from "./aide";

const rien = { especes: 0, cheque: 0, carte: 0, virement: 0 };
const praticien = {
  nom: "Dominique Exemple",
  adresse: "1 place Fictive",
  codePostal: "69001",
  ville: "Lyon",
  siret: "",
  numeroProfessionnel: "RPPS 10000000000",
  tarifCentimes: 6000,
};

function cabinet() {
  const { coeur: premier, rouvrir, dossier } = coeurSansCode("2026-11-15T09:00:00Z");
  premier.creerCode("1234");
  premier.enregistrerPraticien(praticien);
  const { id: patientId } = premier.creerPatient({ nom: "Durand", prenom: "Camille" });
  let coeur: Coeur = premier;
  /** Change de jour, en gardant le titulaire connecté. */
  const le = (date: string) => {
    coeur = rouvrir(`${date}T09:00:00Z`);
    coeur.deverrouiller("1234");
    return coeur;
  };
  const facturer = (montantCentimes = 6000) => {
    const seance = coeur.creerSeance(patientId, { date: "2026-11-15", motif: "Lombalgie secrète" });
    return coeur.emettreFacture(seance.id, { montantCentimes });
  };
  const regler = (id: number, date: string, mode: ModeReglement) => coeur.enregistrerReglement(id, { date, mode });
  return { coeur: premier, dossier, patientId, le, facturer, regler };
}

test("le total facturé et les lignes suivent la date d'émission, bornes comprises", () => {
  const { le, facturer, regler } = cabinet();
  facturer(1000); // 15 novembre : hors période
  le("2026-12-01");
  const premiere = facturer(6000);
  const coeur = le("2026-12-10");
  const seconde = facturer(5000);
  regler(premiere.id, "2026-12-05", "cheque");

  const compta = coeur.compta("2026-12-01", "2026-12-10");

  expect(compta.totalFactureCentimes).toBe(11000);
  expect(compta.factures).toEqual([
    {
      id: premiere.id,
      numero: "2026-0002",
      date: "2026-12-01",
      patient: "Camille Durand",
      montantCentimes: 6000,
      praticienId: 1,
      praticienNom: "Dominique Exemple",
      reglement: { date: "2026-12-05", mode: "cheque" },
    },
    expect.objectContaining({ id: seconde.id, reglement: null }),
  ]);
  expect(compta.enAttente.map((f) => f.numero)).toEqual(["2026-0003"]);
  expect(compta.totalEnAttenteCentimes).toBe(5000);
});

test("l'encaissé suit la date du règlement, réparti par mode, même pour une facture plus ancienne", () => {
  const { le, facturer, regler } = cabinet();
  const novembre = facturer(7000);
  const aussi = facturer(1000);
  const coeur = le("2026-12-10");
  regler(novembre.id, "2026-12-01", "virement");
  regler(aussi.id, "2026-11-30", "especes");
  regler(facturer(6000).id, "2026-12-10", "especes");

  expect(coeur.compta("2026-12-01", "2026-12-10").encaisse).toEqual({
    totalCentimes: 13000,
    parMode: { ...rien, virement: 7000, especes: 6000 },
  });
});

test("une facture annulée et son annulation sortent des totaux et sont listées à part", () => {
  const { le, facturer, regler } = cabinet();
  let coeur = le("2026-12-01");
  const gardee = facturer(5000);
  const annulee = facturer(6000);
  regler(annulee.id, "2026-12-01", "carte");
  coeur = le("2027-01-15");
  coeur.annulerFacture(annulee.id);

  const decembre = coeur.compta("2026-12-01", "2026-12-31");
  const janvier = coeur.compta("2027-01-01", "2027-01-31");

  expect(decembre.totalFactureCentimes).toBe(5000);
  expect(decembre.encaisse).toEqual({ totalCentimes: 0, parMode: rien });
  expect(decembre.factures.map((f) => f.id)).toEqual([gardee.id]);
  expect(janvier.totalFactureCentimes).toBe(0);
  expect(janvier.factures).toEqual([]);
  // Visible depuis la période de la facture comme depuis celle de l'annulation.
  for (const compta of [decembre, janvier]) {
    expect(compta.annulations).toEqual([
      {
        facture: expect.objectContaining({ id: annulee.id, montantCentimes: 6000 }),
        id: expect.any(Number),
        numero: "2027-0001",
        date: "2027-01-15",
      },
    ]);
  }
});

test("le détail par praticien couvre le titulaire et chaque remplaçant", () => {
  const { le, patientId, facturer, regler } = cabinet();
  const coeur = le("2026-12-10");
  const sacha = coeur.creerCompte("Sacha Fictif", "5678");
  coeur.creerCompte("Maé Inventée", "2468");
  coeur.deconnecter();
  coeur.deverrouiller("5678", sacha.id);
  const seance = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi" });
  coeur.deconnecter();
  coeur.deverrouiller("1234");
  regler(coeur.emettreFacture(seance.id, { montantCentimes: 5500 }).id, "2026-12-10", "carte");
  facturer(6000);

  const compta = coeur.compta("2026-12-01", "2026-12-31");

  expect(compta.parPraticien).toEqual([
    { praticienId: 1, nom: "Dominique Exemple", nombreFactures: 1, factureCentimes: 6000, encaisseCentimes: 0, nombreSeances: 0 },
    { praticienId: sacha.id, nom: "Sacha Fictif", nombreFactures: 1, factureCentimes: 5500, encaisseCentimes: 5500, nombreSeances: 1 },
    expect.objectContaining({ nom: "Maé Inventée", nombreFactures: 0, factureCentimes: 0, encaisseCentimes: 0 }),
  ]);
  expect(compta.factures.map((f) => f.praticienNom)).toEqual(["Sacha Fictif", "Dominique Exemple"]);
});

test("les factures d'avant ce suivi sont attribuées au praticien de leur séance, sinon au titulaire", () => {
  const facture = (id: number, seance: string) =>
    `INSERT INTO facture (id, annee, rang, numero, date_emission, praticien, destinataire, patient, libelle,
       montant_centimes, mention_tva, patient_id, seance_id)
     VALUES (${id}, 2026, ${id}, '2026-000${id}', '2026-12-01', '{}', '{}', 'Camille Durand', 'x', 6000, 'x', NULL, ${seance});`;
  const coeur = coeurAncien(
    `INSERT INTO patient (id, nom, prenom, date_naissance, adresse, code_postal, ville, telephone, email,
       profession, antecedents_medicaux, responsable_nom, responsable_prenom, responsable_telephone)
     VALUES (1, 'Durand', 'Camille', '', '', '', '', '', '', '', '', '', '', '');
     INSERT INTO utilisateur (id, nom, code_empreinte) VALUES (1, '', '${empreinte("1234")}'), (2, 'Sacha Fictif', 'x:y');
     INSERT INTO seance (id, patient_id, date, motif, compte_rendu, praticien_id)
     VALUES (1, 1, '2026-12-01', 'Suivi', '', 2);
     ${facture(1, "1")}
     ${facture(2, "NULL")}`,
    10,
  );
  coeur.deverrouiller("1234");

  expect(coeur.compta("2026-12-01", "2026-12-31").factures.map((f) => f.praticienId)).toEqual([2, 1]);
});

test("une période à l'envers est refusée", () => {
  expect(() => cabinet().coeur.compta("2026-12-31", "2026-12-01")).toThrow("La période n'est pas valide.");
});

test("la compta est réservée au titulaire", () => {
  const { coeur, dossier } = cabinet();
  const sacha = coeur.creerCompte("Sacha Fictif", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", sacha.id);

  expect(() => coeur.compta("2026-11-01", "2026-11-30")).toThrow("Réservé au titulaire du cabinet.");
  expect(() => coeur.exporterCompta("2026-11-01", "2026-11-30", join(dossier, "x.xlsx"))).toThrow(
    "Réservé au titulaire du cabinet.",
  );
});

/** Les fichiers d'une archive zip non compressée. */
function ouvrirZip(archive: Buffer): Map<string, string> {
  const fichiers = new Map<string, string>();
  for (let i = 0; archive.readUInt32LE(i) === 0x04034b50; ) {
    const taille = archive.readUInt32LE(i + 18);
    const debut = i + 30 + archive.readUInt16LE(i + 26);
    fichiers.set(archive.toString("utf8", i + 30, debut), archive.toString("utf8", debut, debut + taille));
    i = debut + taille;
  }
  return fichiers;
}

test("l'export Excel reprend la période, sans aucune information médicale", () => {
  const { le, dossier, facturer, regler } = cabinet();
  const coeur = le("2026-12-10");
  regler(facturer(5550).id, "2026-12-10", "cheque");
  coeur.annulerFacture(facturer(4000).id);
  const chemin = join(dossier, "compta.xlsx");

  coeur.exporterCompta("2026-12-01", "2026-12-31", chemin);

  const fichiers = ouvrirZip(readFileSync(chemin));
  const classeur = fichiers.get("xl/workbook.xml")!;
  expect([...classeur.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])).toEqual([
    "Synthèse",
    "Factures",
    "Règlements",
    "Annulations",
  ]);
  const factures = fichiers.get("xl/worksheets/sheet2.xml")!;
  expect(factures).toContain(">2026-0001<");
  expect(factures).toContain(">Camille Durand<");
  expect(factures).toContain("<v>55.5</v>");
  expect(factures).toContain(">Chèque<");
  // Le 10 décembre 2026, tel qu'Excel compte les jours.
  expect(factures).toContain("<v>46366</v>");
  expect(factures).not.toContain(">2026-0002<");
  expect(fichiers.get("xl/worksheets/sheet4.xml")).toContain(">2026-0002<");
  expect([...fichiers.values()].join()).not.toMatch(/Lombalgie/);
});

test("un export impossible à écrire le dit", () => {
  const { coeur, dossier } = cabinet();

  expect(() => coeur.exporterCompta("2026-11-01", "2026-11-30", join(dossier, "absent", "x.xlsx"))).toThrow(
    "Le fichier n'a pas pu être écrit.",
  );
  expect(() => coeur.exporterCompta("2026-11-01", "2026-11-30", join(dossier, "cabinet.db"))).toThrow(".xlsx");
});

test("les séances de la période sont comptées et comparées au facturé", () => {
  const { coeur, patientId } = cabinet();
  const seances = ["2026-11-10", "2026-11-12", "2026-11-14", "2026-10-30"].map(
    (date) => coeur.creerSeance(patientId, { date, motif: "Suivi" }),
  );
  coeur.emettreFacture(seances[0]!.id, { montantCentimes: 6000 });
  coeur.emettreFacture(seances[1]!.id, { montantCentimes: 6000 });

  const novembre = coeur.compta("2026-11-01", "2026-11-30").seances;

  // Trois séances en novembre à 60 € : 180 € attendus, 120 € facturés, une séance sans facture.
  expect(novembre).toEqual({ nombre: 3, sansFacture: 1, attenduCentimes: 18000, ecartCentimes: -6000, etat: "moins_facture" });
  expect(coeur.compta("2026-11-01", "2026-11-30").parPraticien[0]).toMatchObject({ nombreSeances: 3 });
});

test("le facturé est cohérent avec les séances à 5 % près, sinon plus ou moins facturé", () => {
  const { coeur, patientId } = cabinet();
  const a = coeur.creerSeance(patientId, { date: "2026-11-10", motif: "Suivi" });
  const b = coeur.creerSeance(patientId, { date: "2026-11-11", motif: "Suivi" });
  coeur.emettreFacture(a.id, { montantCentimes: 6000 });
  coeur.emettreFacture(b.id, { montantCentimes: 6000 });
  expect(coeur.compta("2026-11-01", "2026-11-30").seances).toMatchObject({ etat: "coherent", ecartCentimes: 0, sansFacture: 0 });

  const c = coeur.creerSeance(patientId, { date: "2026-11-20", motif: "Suivi" });
  coeur.emettreFacture(c.id, { montantCentimes: 9000 });
  expect(coeur.compta("2026-11-01", "2026-11-30").seances).toMatchObject({ nombre: 3, etat: "plus_facture", ecartCentimes: 3000 });

  // Sans séance ni facture, rien à signaler.
  expect(coeur.compta("2027-03-01", "2027-03-31").seances).toMatchObject({ nombre: 0, etat: "coherent" });
});

test("une facture annulée ne compte plus : sa séance redevient sans facture", () => {
  const { coeur, patientId } = cabinet();
  const seance = coeur.creerSeance(patientId, { date: "2026-11-10", motif: "Suivi" });
  const facture = coeur.emettreFacture(seance.id, { montantCentimes: 6000 });
  coeur.annulerFacture(facture.id);

  expect(coeur.compta("2026-11-01", "2026-11-30").seances).toMatchObject({ nombre: 1, sansFacture: 1, etat: "moins_facture" });
});
