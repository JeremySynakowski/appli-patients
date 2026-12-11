import { expect, test } from "vitest";
import { coeurNeuf } from "./aide";

test("une fiche créée avec nom et prénom se relit, les autres champs restant vides", () => {
  const coeur = coeurNeuf();

  const { id } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });

  expect(coeur.lirePatient(id)).toEqual({
    id,
    nom: "Durand",
    prenom: "Camille",
    dateNaissance: "",
    adresse: "",
    codePostal: "",
    ville: "",
    telephone: "",
    email: "",
    profession: "",
    antecedents: "",
    responsableNom: "",
    responsablePrenom: "",
    responsableTelephone: "",
    archive: false,
  });
});

test("tous les champs saisis sont conservés, sans espaces superflus", () => {
  const coeur = coeurNeuf();
  const saisie = {
    nom: "Petit",
    prenom: "Noa",
    dateNaissance: "2020-05-17",
    adresse: "3 rue des Lilas",
    codePostal: "69001",
    ville: "Lyon",
    telephone: "06 00 00 00 00",
    email: "famille.petit@example.org",
    profession: "Élève",
    antecedents: "Naissance par forceps.\nOtites répétées.",
    responsableNom: "Petit",
    responsablePrenom: "Alix",
    responsableTelephone: "06 11 11 11 11",
  };

  const { id } = coeur.creerPatient({ ...saisie, nom: "  Petit ", ville: "Lyon  " });

  expect(coeur.lirePatient(id)).toEqual({ id, ...saisie, archive: false });
});

test.each([
  [{ nom: "  ", prenom: "Camille" }, "Le nom est obligatoire."],
  [{ nom: "Durand", prenom: "" }, "Le prénom est obligatoire."],
  [{ nom: "Durand", prenom: "Camille", dateNaissance: "2023-02-30" }, "La date de naissance n'est pas valide."],
  [{ nom: "Durand", prenom: "Camille", dateNaissance: "2027-01-01" }, "La date de naissance est dans le futur."],
])("la saisie %o est refusée", (saisie, message) => {
  const coeur = coeurNeuf();

  expect(() => coeur.creerPatient(saisie)).toThrow(message);
  expect(coeur.listerPatients()).toEqual([]);
});

test("la liste est dans l'ordre alphabétique français, par nom puis prénom", () => {
  const coeur = coeurNeuf();
  for (const [nom, prenom] of [["Faure", "Zoé"], ["étienne", "Paul"], ["Durand", "Max"], ["Durand", "Anne"]]) {
    coeur.creerPatient({ nom: nom!, prenom: prenom! });
  }

  expect(coeur.listerPatients().map((p) => `${p.nom} ${p.prenom}`)).toEqual([
    "Durand Anne",
    "Durand Max",
    "étienne Paul",
    "Faure Zoé",
  ]);
});

test("une fiche est modifiable", () => {
  const coeur = coeurNeuf();
  const patient = coeur.creerPatient({ nom: "Durand", prenom: "Camille", ville: "Lyon" });

  coeur.modifierPatient(patient.id, { ...patient, ville: "Villeurbanne" });

  expect(coeur.lirePatient(patient.id).ville).toBe("Villeurbanne");
});

test("modifier ou lire une fiche inexistante est une erreur", () => {
  const coeur = coeurNeuf();

  expect(() => coeur.lirePatient(42)).toThrow("Patient introuvable.");
  expect(() => coeur.modifierPatient(42, { nom: "A", prenom: "B" })).toThrow("Patient introuvable.");
});

test("les doublons sont signalés : mêmes nom, prénom et date de naissance, accents et casse ignorés", () => {
  const coeur = coeurNeuf();
  const existant = coeur.creerPatient({ nom: "Lefèvre", prenom: "Zoé", dateNaissance: "1990-01-02" });

  const doublons = coeur.chercherDoublons({ nom: "LEFEVRE", prenom: "zoe", dateNaissance: "1990-01-02" });

  expect(doublons.map((p) => p.id)).toEqual([existant.id]);
  expect(coeur.chercherDoublons({ nom: "Lefèvre", prenom: "Zoé", dateNaissance: "1991-01-02" })).toEqual([]);
});

test("une fiche n'est pas son propre doublon, et un doublon n'empêche pas la création", () => {
  const coeur = coeurNeuf();
  const saisie = { nom: "Durand", prenom: "Camille", dateNaissance: "1990-01-02" };
  const premier = coeur.creerPatient(saisie);

  expect(coeur.chercherDoublons(saisie, premier.id)).toEqual([]);
  coeur.creerPatient(saisie);
  expect(coeur.listerPatients()).toHaveLength(2);
});
