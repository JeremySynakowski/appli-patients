import { expect, test } from "vitest";
import type { Coeur } from "../src/coeur";
import { empreinte } from "../src/coeur/codes";
import { coeurAncien, coeurNeuf } from "./aide";

const praticien = {
  nom: "Dominique Exemple",
  adresse: "1 place Fictive",
  codePostal: "69001",
  ville: "Lyon",
  siret: "",
  numeroProfessionnel: "RPPS 10000000000",
  tarifCentimes: 6000,
};

const noms = (coeur: Coeur) => coeur.listerTypesSeance().map((t) => t.nom);
const typeNomme = (coeur: Coeur, nom: string) => coeur.listerTypesSeance().find((t) => t.nom === nom)!;

function cabinet() {
  const coeur = coeurNeuf();
  coeur.enregistrerPraticien(praticien);
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const seance = (typeId?: number | null) =>
    coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi", typeId });
  return { coeur, patientId, seance };
}

test("les types de consultation sont livrés, sans tarif propre", () => {
  const coeur = coeurNeuf();

  expect(noms(coeur)).toEqual([
    "Adulte",
    "Enfant",
    "Bébé",
    "Femme enceinte",
    "Post-partum",
    "Fertilité",
    "Douleurs pelviennes",
  ]);
  expect(coeur.listerTypesSeance().every((t) => t.actif && t.tarifCentimes === null)).toBe(true);
});

test("le titulaire ajoute un type et le renomme, avec son tarif", () => {
  const coeur = coeurNeuf();

  const { id } = coeur.creerTypeSeance({ nom: "  Sportif ", tarifCentimes: 7000 });
  expect(noms(coeur).at(-1)).toBe("Sportif");

  coeur.modifierTypeSeance(id, { nom: "Sportif de haut niveau", tarifCentimes: null });

  expect(typeNomme(coeur, "Sportif de haut niveau")).toEqual({
    id,
    nom: "Sportif de haut niveau",
    tarifCentimes: null,
    actif: true,
    modele: "",
  });
});

test.each([
  [{ nom: " ", tarifCentimes: null }, "Renseignez le nom."],
  [{ nom: "Sportif", tarifCentimes: 0 }, "Le montant doit être supérieur à zéro."],
])("le type %o est refusé", (saisie, message) => {
  const coeur = coeurNeuf();

  expect(() => coeur.creerTypeSeance(saisie)).toThrow(message);
  expect(noms(coeur)).toHaveLength(7);
});

test("l'ordre des types se change d'un cran, sans dépasser les extrémités", () => {
  const coeur = coeurNeuf();
  const bebe = typeNomme(coeur, "Bébé").id;

  coeur.deplacerTypeSeance(bebe, -1);
  expect(noms(coeur).slice(0, 3)).toEqual(["Adulte", "Bébé", "Enfant"]);

  coeur.deplacerTypeSeance(bebe, -1);
  coeur.deplacerTypeSeance(bebe, -1);
  expect(noms(coeur).slice(0, 3)).toEqual(["Bébé", "Adulte", "Enfant"]);

  coeur.deplacerTypeSeance(bebe, 1);
  expect(noms(coeur).slice(0, 3)).toEqual(["Adulte", "Bébé", "Enfant"]);
});

test("une séance porte le type choisi, ou aucun", () => {
  const { coeur, patientId, seance } = cabinet();
  const bebe = typeNomme(coeur, "Bébé").id;

  expect(seance(bebe)).toMatchObject({ typeId: bebe, typeNom: "Bébé" });
  expect(seance()).toMatchObject({ typeId: null, typeNom: "" });
  expect(() => seance(999)).toThrow("Type de consultation introuvable.");
  expect(coeur.listerSeances(patientId)).toHaveLength(2);
});

test("un type désactivé n'est plus attribuable, mais reste sur les séances qui l'avaient", () => {
  const { coeur, seance } = cabinet();
  const bebe = typeNomme(coeur, "Bébé").id;
  const ancienne = seance(bebe);

  coeur.desactiverTypeSeance(bebe);

  expect(typeNomme(coeur, "Bébé").actif).toBe(false);
  expect(() => seance(bebe)).toThrow("Ce type de consultation n'est plus proposé.");
  expect(() => coeur.modifierSeance(seance().id, { ...ancienne })).toThrow("n'est plus proposé");
  expect(coeur.modifierSeance(ancienne.id, { ...ancienne, motif: "Contrôle" }).typeNom).toBe("Bébé");

  coeur.reactiverTypeSeance(bebe);
  expect(seance(bebe).typeNom).toBe("Bébé");
});

test("la facture propose le tarif du type, à défaut le tarif par défaut", () => {
  const { coeur, seance } = cabinet();
  const bebe = typeNomme(coeur, "Bébé").id;
  coeur.modifierTypeSeance(bebe, { nom: "Bébé", tarifCentimes: 4500 });

  expect(coeur.preparerFacture(seance(bebe).id).montantCentimes).toBe(4500);
  expect(coeur.preparerFacture(seance(typeNomme(coeur, "Adulte").id).id).montantCentimes).toBe(6000);
  expect(coeur.preparerFacture(seance().id).montantCentimes).toBe(6000);
});

test("le type ne figure jamais sur la facture, dont le montant reste libre", () => {
  const { coeur, seance } = cabinet();
  const enceinte = typeNomme(coeur, "Femme enceinte").id;

  const facture = coeur.emettreFacture(seance(enceinte).id, { reglement: "carte", montantCentimes: 5200 });

  expect(facture.montantCentimes).toBe(5200);
  expect(JSON.stringify(facture)).not.toMatch(/enceinte/i);
});

test("les séances d'avant les types restent sans type", () => {
  const coeur = coeurAncien(
    `INSERT INTO patient (id, nom, prenom, date_naissance, adresse, code_postal, ville, telephone, email,
       profession, antecedents_medicaux, responsable_nom, responsable_prenom, responsable_telephone)
     VALUES (1, 'Durand', 'Camille', '', '', '', '', '', '', '', '', '', '', '');
     INSERT INTO utilisateur (id, nom, code_empreinte) VALUES (1, '', '${empreinte("1234")}');
     INSERT INTO seance (id, patient_id, date, motif, compte_rendu, praticien_id)
     VALUES (1, 1, '2026-12-10', 'Suivi', '', 1)`,
    9,
  );
  coeur.deverrouiller("1234");

  expect(coeur.listerSeances(1)).toMatchObject([{ motif: "Suivi", typeId: null, typeNom: "" }]);
});

test("un remplaçant lit les types et les choisit, sans pouvoir les gérer", () => {
  const { coeur, patientId } = cabinet();
  const remplacant = coeur.creerCompte("Sacha Fictif", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", remplacant.id);
  const adulte = typeNomme(coeur, "Adulte").id;

  expect(coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi", typeId: adulte }).typeNom).toBe("Adulte");

  for (const operation of [
    () => coeur.creerTypeSeance({ nom: "Sportif", tarifCentimes: null }),
    () => coeur.modifierTypeSeance(adulte, { nom: "Adulte", tarifCentimes: 1 }),
    () => coeur.deplacerTypeSeance(adulte, 1),
    () => coeur.desactiverTypeSeance(adulte),
    () => coeur.reactiverTypeSeance(adulte),
  ]) {
    expect(operation).toThrow("Réservé au titulaire du cabinet.");
  }
});
