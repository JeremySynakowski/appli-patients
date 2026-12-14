import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { ouvrirCoeur, type Coffre, type NatureChamp } from "../src/coeur";
import { coeurNeuf, coeurSansCode } from "./aide";

function cabinet() {
  const coeur = coeurNeuf();
  const patient = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const [adulte, enfant] = coeur.listerTypesSeance();
  /** Un champ sur la fiche patient, ou sur le type de séance donné. */
  const ajouter = (libelle: string, nature: NatureChamp = "texte", typeId: number | null = null, choix?: string[]) =>
    coeur.creerChamp({ typeId, libelle, nature, choix });
  return { coeur, patient, adulte: adulte!, enfant: enfant!, ajouter };
}

const libelles = (champs: Array<{ libelle: string }>) => champs.map((c) => c.libelle);

test.each([
  ["texte", "Gaucher"],
  ["texte_long", "Première ligne\nSeconde ligne"],
  ["case", "oui"],
  ["liste", "Course"],
  ["nombre", "72.5"],
  ["date", "2026-01-31"],
] as const)("un champ « %s » ajouté à la fiche patient se remplit", (nature, valeur) => {
  const { coeur, patient, ajouter } = cabinet();
  const { id } = ajouter("Champ", nature, null, ["Course", "Natation"]);

  coeur.modifierPatient(patient.id, { ...patient, personnalises: { [id]: valeur } });

  expect(coeur.lirePatient(patient.id).personnalises).toEqual({ [id]: valeur });
});

test("un champ se remplit dès la création de la fiche ou de la séance", () => {
  const { coeur, adulte, ajouter } = cabinet();
  const surFiche = ajouter("Sport");
  const surSeance = ajouter("Posture", "texte", adulte.id);

  const patient = coeur.creerPatient({ nom: "Martin", prenom: "Paul", personnalises: { [surFiche.id]: "Judo" } });
  const seance = coeur.creerSeance(patient.id, {
    date: "2026-12-10",
    motif: "Suivi",
    typeId: adulte.id,
    personnalises: { [surSeance.id]: "Voûtée" },
  });

  expect(patient.personnalises).toEqual({ [surFiche.id]: "Judo" });
  expect(seance.personnalises).toEqual({ [surSeance.id]: "Voûtée" });
  expect(coeur.listerSeances(patient.id)[0]?.personnalises).toEqual({ [surSeance.id]: "Voûtée" });
});

test.each([
  ["nombre", "douze", "« Champ » : saisissez un nombre."],
  ["date", "2026-02-30", "« Champ » : la date n'est pas valide."],
  ["liste", "Escalade", "« Champ » : choisissez une valeur de la liste."],
  ["case", "peut-être", "« Champ » : la case est cochée ou non."],
] as const)("une valeur qui ne convient pas à un champ « %s » est refusée, sans rien enregistrer", (nature, valeur, message) => {
  const { coeur, ajouter } = cabinet();
  const { id } = ajouter("Champ", nature, null, ["Course"]);

  expect(() => coeur.creerPatient({ nom: "Martin", prenom: "Paul", personnalises: { [id]: valeur } })).toThrow(message);
  expect(coeur.listerPatients().map((p) => p.nom)).toEqual(["Durand"]);
});

test("une virgule est acceptée dans un nombre, et une valeur vidée disparaît", () => {
  const { coeur, patient, ajouter } = cabinet();
  const { id } = ajouter("Poids", "nombre");

  expect(coeur.modifierPatient(patient.id, { ...patient, personnalises: { [id]: " 72,5 " } }).personnalises).toEqual({
    [id]: "72.5",
  });
  expect(coeur.modifierPatient(patient.id, { ...patient, personnalises: { [id]: "" } }).personnalises).toEqual({});
});

test("modifier une fiche sans parler d'un champ n'efface pas sa valeur", () => {
  const { coeur, patient, ajouter } = cabinet();
  const { id } = ajouter("Sport");
  coeur.modifierPatient(patient.id, { ...patient, personnalises: { [id]: "Judo" } });

  coeur.modifierPatient(patient.id, { nom: "Durand", prenom: "Camille", ville: "Lyon" });

  expect(coeur.lirePatient(patient.id).personnalises).toEqual({ [id]: "Judo" });
});

test("un champ ne se remplit que là où il a été ajouté", () => {
  const { coeur, patient, adulte, enfant, ajouter } = cabinet();
  const deLEnfant = ajouter("Percentile", "texte", enfant.id);
  const personnalises = { [deLEnfant.id]: "50" };
  const refus = "Ce champ ne s'applique pas ici.";

  expect(() => coeur.modifierPatient(patient.id, { ...patient, personnalises })).toThrow(refus);
  expect(() =>
    coeur.creerSeance(patient.id, { date: "2026-12-10", motif: "Suivi", typeId: adulte.id, personnalises }),
  ).toThrow(refus);
  expect(() => coeur.creerSeance(patient.id, { date: "2026-12-10", motif: "Suivi", personnalises })).toThrow(refus);
  expect(coeur.listerSeances(patient.id)).toEqual([]);
});

test("une séance qui change de type garde ce qui avait été saisi", () => {
  const { coeur, patient, adulte, enfant, ajouter } = cabinet();
  const { id } = ajouter("Posture", "texte", adulte.id);
  const seance = coeur.creerSeance(patient.id, {
    date: "2026-12-10",
    motif: "Suivi",
    typeId: adulte.id,
    personnalises: { [id]: "Voûtée" },
  });

  const modifiee = coeur.modifierSeance(seance.id, { ...seance, typeId: enfant.id });

  expect(modifiee.personnalises).toEqual({ [id]: "Voûtée" });
});

test("le libellé et l'ordre se modifient, chaque fiche ayant son propre ordre", () => {
  const { coeur, adulte, ajouter } = cabinet();
  const sport = ajouter("Sport");
  ajouter("Posture", "texte", adulte.id);
  const lateralite = ajouter("Latéralité");

  coeur.modifierChamp(sport.id, { libelle: "Activité sportive" });
  coeur.deplacerChamp(lateralite.id, -1);

  expect(libelles(coeur.listerChamps().filter((c) => c.typeId === null))).toEqual(["Latéralité", "Activité sportive"]);
});

test("masquer un champ conserve les valeurs, le réafficher les retrouve", () => {
  const { coeur, patient, ajouter } = cabinet();
  const { id } = ajouter("Sport");
  coeur.modifierPatient(patient.id, { ...patient, personnalises: { [id]: "Judo" } });

  coeur.masquerChamp(id);
  expect(coeur.listerChamps()[0]?.masque).toBe(true);
  coeur.modifierPatient(patient.id, { nom: "Durand", prenom: "Camille" });
  coeur.afficherChamp(id);

  expect(coeur.listerChamps()[0]?.masque).toBe(false);
  expect(coeur.lirePatient(patient.id).personnalises).toEqual({ [id]: "Judo" });
});

test("une valeur retirée d'une liste reste sur les fiches qui la portaient", () => {
  const { coeur, patient, ajouter } = cabinet();
  const { id } = ajouter("Sport", "liste", null, ["Judo", "Course"]);
  const rempli = coeur.modifierPatient(patient.id, { ...patient, personnalises: { [id]: "Judo" } });

  coeur.modifierChamp(id, { libelle: "Sport", choix: ["Course"] });

  expect(coeur.modifierPatient(patient.id, rempli).personnalises).toEqual({ [id]: "Judo" });
});

test.each([
  [{ typeId: null, libelle: " ", nature: "texte" as const }, "Renseignez le libellé."],
  [{ typeId: null, libelle: "Sport", nature: "liste" as const, choix: [" "] }, "Ajoutez au moins un choix."],
  [{ typeId: null, libelle: "Sport", nature: "photo" as NatureChamp }, "Nature de champ inconnue."],
  [{ typeId: 999, libelle: "Sport", nature: "texte" as const }, "Type de consultation introuvable."],
])("le champ %o est refusé", (saisie, message) => {
  const { coeur } = cabinet();

  expect(() => coeur.creerChamp(saisie)).toThrow(message);
  expect(coeur.listerChamps()).toEqual([]);
});

test("seul le titulaire définit les champs ; un remplaçant les remplit", () => {
  const { coeur, patient, ajouter } = cabinet();
  const { id } = ajouter("Sport");
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", remplacant.id);

  for (const operation of [
    () => coeur.creerChamp({ typeId: null, libelle: "Autre", nature: "texte" }),
    () => coeur.modifierChamp(id, { libelle: "Autre" }),
    () => coeur.deplacerChamp(id, 1),
    () => coeur.placerChamp(id, 0),
    () => coeur.annulerDernierChangementChamp(),
    () => coeur.masquerChamp(id),
    () => coeur.afficherChamp(id),
  ]) {
    expect(operation).toThrow("Réservé au titulaire du cabinet.");
  }
  expect(libelles(coeur.listerChamps())).toEqual(["Sport"]);
  expect(coeur.modifierPatient(patient.id, { ...patient, personnalises: { [id]: "Judo" } }).personnalises).toEqual({
    [id]: "Judo",
  });
});

test("les champs restent verrouillés sans le code", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("1234");

  expect(() => rouvrir().listerChamps()).toThrow("Application verrouillée.");
});

test("la suppression définitive d'un patient efface les valeurs de sa fiche et de ses séances", () => {
  const { coeur, dossier } = coeurSansCode();
  coeur.creerCode("1234");
  const surFiche = coeur.creerChamp({ typeId: null, libelle: "Sport", nature: "texte" });
  const adulte = coeur.listerTypesSeance()[0]!;
  const surSeance = coeur.creerChamp({ typeId: adulte.id, libelle: "Posture", nature: "texte" });
  const { id } = coeur.creerPatient({ nom: "Durand", prenom: "Camille", personnalises: { [surFiche.id]: "Judo" } });
  coeur.creerSeance(id, {
    date: "2026-12-10",
    motif: "Suivi",
    typeId: adulte.id,
    personnalises: { [surSeance.id]: "Voûtée" },
  });

  coeur.supprimerPatient(id, "Durand");

  // Rien du cœur ne relit un patient effacé : on regarde dans la base.
  const base = new DatabaseSync(join(dossier, "cabinet.db"));
  const restantes = base.prepare("SELECT valeur FROM valeur_patient UNION ALL SELECT valeur FROM valeur_seance").all();
  base.close();
  expect(restantes).toEqual([]);
});

test("les champs et leurs valeurs reviennent avec la restauration d'une sauvegarde", () => {
  const racine = mkdtempSync(join(tmpdir(), "appli-patients-"));
  const cle = mkdtempSync(join(tmpdir(), "appli-patients-cle-"));
  const coffre: Coffre = {
    proteger: (secret) => secret.toString("base64"),
    reveler: (protege) => Buffer.from(protege, "base64"),
  };
  const ouvrir = () =>
    ouvrirCoeur({ dossierDonnees: racine, horloge: () => new Date("2026-12-11T09:00:00Z"), coffre });
  let coeur = ouvrir();
  try {
    coeur.creerCode("1234");
    const champ = coeur.creerChamp({ typeId: null, libelle: "Sport", nature: "texte" });
    const patient = coeur.creerPatient({ nom: "Durand", prenom: "Camille", personnalises: { [champ.id]: "Judo" } });
    coeur.configurerSauvegarde(cle, "tournesol-bleu-42");
    const fichier = join(cle, readdirSync(cle)[0]!);
    coeur.modifierPatient(patient.id, { ...patient, personnalises: { [champ.id]: "Course" } });

    coeur.restaurerSauvegarde(fichier, "tournesol-bleu-42");
    coeur = ouvrir();
    coeur.deverrouiller("1234");

    expect(coeur.listerChamps()).toEqual([champ]);
    expect(coeur.lirePatient(patient.id).personnalises).toEqual({ [champ.id]: "Judo" });
  } finally {
    coeur.fermer();
    rmSync(racine, { recursive: true, force: true });
    rmSync(cle, { recursive: true, force: true });
  }
});

test("un champ s'ajoute à la place demandée de sa fiche", () => {
  const { coeur, adulte, ajouter } = cabinet();
  ajouter("A");
  ajouter("B");
  ajouter("Sur séance", "texte", adulte.id);

  coeur.creerChamp({ typeId: null, libelle: "Milieu", nature: "texte", rang: 1 });
  coeur.creerChamp({ typeId: null, libelle: "Début", nature: "texte", rang: 0 });
  coeur.creerChamp({ typeId: null, libelle: "Fin", nature: "texte" });

  const fiche = coeur.listerChamps().filter((c) => c.typeId === null);
  expect(libelles(fiche)).toEqual(["Début", "A", "Milieu", "B", "Fin"]);
  expect(libelles(coeur.listerChamps().filter((c) => c.typeId === adulte.id))).toEqual(["Sur séance"]);
});

test("un champ se place à un rang précis sans toucher aux autres fiches", () => {
  const { coeur, adulte, ajouter } = cabinet();
  const a = ajouter("A");
  ajouter("B");
  const c = ajouter("C");
  ajouter("Sur séance", "texte", adulte.id);

  coeur.placerChamp(c.id, 0);
  expect(libelles(coeur.listerChamps().filter((x) => x.typeId === null))).toEqual(["C", "A", "B"]);
  coeur.placerChamp(a.id, 2);
  expect(libelles(coeur.listerChamps().filter((x) => x.typeId === null))).toEqual(["C", "B", "A"]);
  expect(libelles(coeur.listerChamps().filter((x) => x.typeId === adulte.id))).toEqual(["Sur séance"]);
  expect(() => coeur.placerChamp(a.id, 3)).toThrow("Place inconnue.");
  expect(() => coeur.placerChamp(a.id, -1)).toThrow("Place inconnue.");
});

test("on annule le dernier geste, un par un, jusqu'à ce qu'il n'y en ait plus", () => {
  const { coeur, ajouter } = cabinet();
  const sport = ajouter("Sport");
  const poids = ajouter("Poids", "nombre");

  coeur.modifierChamp(sport.id, { libelle: "Activité" });
  coeur.placerChamp(poids.id, 0);
  coeur.masquerChamp(sport.id);

  expect(coeur.annulerDernierChangementChamp()).toBe("Masquage de « Activité »");
  expect(coeur.listerChamps().find((c) => c.id === sport.id)!.masque).toBe(false);
  expect(coeur.annulerDernierChangementChamp()).toBe("Déplacement de « Poids »");
  expect(libelles(coeur.listerChamps())).toEqual(["Sport", "Poids"].map((l) => (l === "Sport" ? "Activité" : l)));
  expect(coeur.annulerDernierChangementChamp()).toBe("Modification de « Sport »");
  expect(libelles(coeur.listerChamps())).toEqual(["Sport", "Poids"]);
  // Les deux ajouts du départ se défont aussi : l'ajout masque le champ, il ne le supprime pas.
  expect(coeur.annulerDernierChangementChamp()).toBe("Ajout de « Poids »");
  expect(coeur.annulerDernierChangementChamp()).toBe("Ajout de « Sport »");
  expect(coeur.listerChamps().every((c) => c.masque)).toBe(true);
  expect(coeur.annulerDernierChangementChamp()).toBeNull();
});

test("annuler un renommage rend aussi les choix d'une liste, et la valeur saisie reste", () => {
  const { coeur, patient, ajouter } = cabinet();
  const { id } = ajouter("Sport", "liste", null, ["Course", "Natation"]);
  coeur.modifierPatient(patient.id, { ...patient, personnalises: { [id]: "Course" } });

  coeur.modifierChamp(id, { libelle: "Activité", choix: ["Course", "Judo"] });
  coeur.annulerDernierChangementChamp();

  expect(coeur.listerChamps()[0]).toMatchObject({ libelle: "Sport", choix: ["Course", "Natation"] });
  expect(coeur.lirePatient(patient.id).personnalises).toEqual({ [id]: "Course" });
});

test("la nature d'un champ déjà créé ne se change pas", () => {
  const { coeur, ajouter } = cabinet();
  const { id } = ajouter("Poids", "nombre");

  coeur.modifierChamp(id, { libelle: "Masse" });

  expect(coeur.listerChamps()[0]).toMatchObject({ libelle: "Masse", nature: "nombre" });
});
