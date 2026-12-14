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
  const type = coeur.creerTypeSeance({ nom: "Enfant suivi", tarifCentimes: null });
  const { id: patientId } = coeur.creerPatient({
    nom: "Durand",
    prenom: "Camille",
    dateNaissance: "2018-06-01",
    antecedentsMedicaux: "Asthme",
    antecedentsFamiliaux: "Scoliose",
    traitements: "",
  });
  return { coeur, type, patientId };
}

test("le titulaire rédige le modèle d'un type, que la liste restitue", () => {
  const { coeur, type } = cabinet();
  expect(type.modele).toBe("");

  coeur.modifierTypeSeance(type.id, { nom: "Enfant suivi", tarifCentimes: null, modele: "  Bilan de {patient}.  " });

  expect(coeur.listerTypesSeance().find((t) => t.id === type.id)?.modele).toBe("Bilan de {patient}.");
});

test("modifier un type sans parler du modèle le garde", () => {
  const { coeur, type } = cabinet();
  coeur.modifierTypeSeance(type.id, { nom: "Enfant suivi", tarifCentimes: null, modele: "Bilan." });

  coeur.modifierTypeSeance(type.id, { nom: "Enfant", tarifCentimes: 4000 });

  expect(coeur.listerTypesSeance().find((t) => t.id === type.id)).toMatchObject({ nom: "Enfant", modele: "Bilan." });
});

test("un repère inconnu est refusé, à la création comme à la modification", () => {
  const { coeur, type } = cabinet();

  expect(() => coeur.creerTypeSeance({ nom: "Autre", tarifCentimes: null, modele: "Bonjour {prenom}" })).toThrow("{prenom}");
  expect(() => coeur.modifierTypeSeance(type.id, { nom: "X", tarifCentimes: null, modele: "{champ:}" })).toThrow("{champ:}");
});

test("le modèle insère nom, âge, date, antécédents et traitements ; ce qui manque devient une zone à compléter", () => {
  const { coeur, type, patientId } = cabinet();
  coeur.modifierTypeSeance(type.id, {
    nom: "Enfant suivi",
    tarifCentimes: null,
    modele: "{patient}, {age}, vu le {date}.\n{antecedents}\nTraitements : {traitements}\nConclusion : […]",
  });

  expect(coeur.preremplirCompteRendu(type.id, patientId, "2026-12-14")).toBe(
    [
      "Camille Durand, 8 ans, vu le 14 décembre 2026.",
      "Antécédents médicaux : Asthme",
      "Antécédents familiaux : Scoliose",
      "Traitements : […]",
      "Conclusion : […]",
    ].join("\n"),
  );
});

test("sans date de naissance ni antécédents, des zones à compléter", () => {
  const { coeur, type } = cabinet();
  const { id: autre } = coeur.creerPatient({ nom: "Martin", prenom: "Alex" });
  coeur.modifierTypeSeance(type.id, { nom: "Enfant suivi", tarifCentimes: null, modele: "{age} / {antecedents}" });

  expect(coeur.preremplirCompteRendu(type.id, autre, "2026-12-14")).toBe("[…] / […]");
});

test("le modèle insère les champs de la séance déjà saisis, selon leur libellé", () => {
  const { coeur, type, patientId } = cabinet();
  const poids = coeur.creerChamp({ typeId: type.id, libelle: "Poids (kg)", nature: "nombre" });
  const sportif = coeur.creerChamp({ typeId: type.id, libelle: "Sportif", nature: "case" });
  const ailleurs = coeur.creerChamp({ typeId: null, libelle: "Poids (kg)", nature: "nombre" });
  coeur.modifierTypeSeance(type.id, {
    nom: "Enfant suivi",
    tarifCentimes: null,
    modele: "Poids : {champ:poids (KG)} ; sportif : {champ:Sportif} ; taille : {champ:Taille}",
  });

  const saisis = { [poids.id]: "27.5", [sportif.id]: "oui", [ailleurs.id]: "99" };
  expect(coeur.preremplirCompteRendu(type.id, patientId, "2026-12-14", saisis)).toBe(
    "Poids : 27,5 ; sportif : Oui ; taille : […]",
  );
  expect(coeur.preremplirCompteRendu(type.id, patientId, "2026-12-14")).toBe("Poids : […] ; sportif : […] ; taille : […]");
});

test("un champ masqué n'est plus inséré", () => {
  const { coeur, type, patientId } = cabinet();
  const poids = coeur.creerChamp({ typeId: type.id, libelle: "Poids", nature: "nombre" });
  coeur.modifierTypeSeance(type.id, { nom: "Enfant suivi", tarifCentimes: null, modele: "{champ:Poids}" });
  coeur.masquerChamp(poids.id);

  expect(coeur.preremplirCompteRendu(type.id, patientId, "2026-12-14", { [poids.id]: "27" })).toBe("[…]");
});

test("sans modèle, rien n'est prérempli ; date invalide ou patient inconnu refusés", () => {
  const { coeur, type, patientId } = cabinet();

  expect(coeur.preremplirCompteRendu(type.id, patientId, "2026-12-14")).toBe("");
  coeur.modifierTypeSeance(type.id, { nom: "Enfant suivi", tarifCentimes: null, modele: "Bilan." });
  expect(() => coeur.preremplirCompteRendu(type.id, patientId, "demain")).toThrow("date");
  expect(() => coeur.preremplirCompteRendu(type.id, 999, "2026-12-14")).toThrow();
  expect(() => coeur.preremplirCompteRendu(999, patientId, "2026-12-14")).toThrow();
});

test("le préremplissage n'écrit rien : le texte de la séance reste celui qu'on saisit", () => {
  const { coeur, type, patientId } = cabinet();
  coeur.modifierTypeSeance(type.id, { nom: "Enfant suivi", tarifCentimes: null, modele: "Modèle {patient}" });

  coeur.preremplirCompteRendu(type.id, patientId, "2026-12-14");
  const seance = coeur.creerSeance(patientId, { date: "2026-12-14", motif: "Suivi", typeId: type.id, compteRendu: "Mon texte" });

  expect(seance.compteRendu).toBe("Mon texte");
});

test("le compte rendu à exporter porte l'en-tête du cabinet, sans le tarif", () => {
  const { coeur, type, patientId } = cabinet();
  const seance = coeur.creerSeance(patientId, {
    date: "2026-12-14",
    motif: "Suivi",
    typeId: type.id,
    compteRendu: "Texte du compte rendu",
  });

  const { tarifCentimes: _, ...cabinetSansTarif } = praticien;
  expect(coeur.compteRendu(seance.id)).toEqual({
    cabinet: cabinetSansTarif,
    patient: "Camille Durand",
    date: "2026-12-14",
    typeNom: "Enfant suivi",
    motif: "Suivi",
    texte: "Texte du compte rendu",
    praticienNom: "Dominique Exemple",
  });
});

test("un remplaçant prérempli et exporte, mais ne rédige pas les modèles", () => {
  const { coeur, type, patientId } = cabinet();
  coeur.modifierTypeSeance(type.id, { nom: "Enfant suivi", tarifCentimes: null, modele: "Bilan de {patient}" });
  const seance = coeur.creerSeance(patientId, { date: "2026-12-14", motif: "Suivi", compteRendu: "Texte" });
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", remplacant.id);

  expect(coeur.preremplirCompteRendu(type.id, patientId, "2026-12-14")).toBe("Bilan de Camille Durand");
  expect(coeur.compteRendu(seance.id).cabinet.nom).toBe("Dominique Exemple");
  expect(() => coeur.modifierTypeSeance(type.id, { nom: "X", tarifCentimes: null, modele: "Autre" })).toThrow();
});

test("rien sans le code", () => {
  const { coeur, type, patientId } = cabinet();
  coeur.deconnecter();

  expect(() => coeur.preremplirCompteRendu(type.id, patientId, "2026-12-14")).toThrow();
  expect(() => coeur.compteRendu(1)).toThrow();
});
