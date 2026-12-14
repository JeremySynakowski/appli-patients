import { expect, test } from "vitest";
import { coeurAncien, coeurNeuf } from "./aide";

test("une fiche créée avec nom et prénom se relit, les autres champs restant vides", () => {
  const coeur = coeurNeuf();

  const { id } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });

  expect(coeur.lirePatient(id)).toEqual({
    id,
    nom: "Durand",
    prenom: "Camille",
    nomNaissance: "",
    dateNaissance: "",
    ageEnMois: null,
    sexe: "",
    adresse: "",
    codePostal: "",
    ville: "",
    telephone: "",
    email: "",
    profession: "",
    antecedentsMedicaux: "",
    antecedentsChirurgicaux: "",
    antecedentsTraumatiques: "",
    antecedentsFamiliaux: "",
    traitements: "",
    responsableNom: "",
    responsablePrenom: "",
    responsableTelephone: "",
    archive: false,
    personnalises: {},
  });
});

test("tous les champs saisis sont conservés, sans espaces superflus", () => {
  const coeur = coeurNeuf();
  const saisie = {
    nom: "Petit",
    nomNaissance: "Martin",
    prenom: "Noa",
    dateNaissance: "2020-05-17",
    sexe: "F" as const,
    ville: "Lyon",
    telephone: "06 00 00 00 00",
    email: "famille.petit@example.org",
    profession: "Élève",
    antecedentsMedicaux: "Naissance par forceps.\nOtites répétées.",
    antecedentsChirurgicaux: "Végétations.",
    antecedentsTraumatiques: "Chute de vélo.",
    antecedentsFamiliaux: "Scoliose maternelle.",
    traitements: "Vitamine D.",
  };

  const { id } = coeur.creerPatient({ ...saisie, nom: "  Petit ", ville: "Lyon  " });

  expect(coeur.lirePatient(id)).toEqual({
    id,
    ...saisie,
    adresse: "",
    codePostal: "",
    responsableNom: "",
    responsablePrenom: "",
    responsableTelephone: "",
    ageEnMois: 78,
    archive: false,
    personnalises: {},
  });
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

test("une fiche d'avant le remaniement garde son adresse, et ses antécédents deviennent médicaux", () => {
  const coeur = coeurAncien(`INSERT INTO patient (id, nom, prenom, date_naissance, adresse, code_postal, ville,
      telephone, email, profession, antecedents, responsable_nom, responsable_prenom, responsable_telephone)
    VALUES (1, 'Durand', 'Camille', '', '3 rue des Lilas', '69002', 'Lyon', '', '', '', 'Asthme', '', '', '')`);

  expect(coeur.lirePatient(1)).toMatchObject({ antecedentsMedicaux: "Asthme", antecedentsChirurgicaux: "" });

  coeur.modifierPatient(1, { ...coeur.lirePatient(1), ville: "Paris" });

  expect(coeur.lirePatient(1)).toMatchObject({ adresse: "3 rue des Lilas", codePostal: "69002", ville: "Paris" });
});

test.each([
  ["2026-12-11", 0],
  ["2026-11-12", 0],
  ["2026-11-11", 1],
  ["1990-12-12", 431],
  ["1990-12-11", 432],
  ["", null],
])("né le « %s », l'âge au 11 décembre 2026 est de %s mois", (dateNaissance, ageEnMois) => {
  const coeur = coeurNeuf("2026-12-11T09:00:00Z");

  expect(coeur.creerPatient({ nom: "Durand", prenom: "Camille", dateNaissance }).ageEnMois).toBe(ageEnMois);
});

test("un sexe inconnu est refusé", () => {
  const saisie = { nom: "Durand", prenom: "Camille", sexe: "X" as "F" };

  expect(() => coeurNeuf().creerPatient(saisie)).toThrow("Le sexe n'est pas valide.");
});

test("modifier une fiche sans les anciens antécédents en texte libre les conserve", () => {
  const coeur = coeurNeuf();
  const { id } = coeur.creerPatient({ nom: "Durand", prenom: "Camille", antecedentsMedicaux: "Asthme", traitements: "Aucun" });

  const modifie = coeur.modifierPatient(id, { nom: "Durand", prenom: "Camille", ville: "Lyon" });

  expect(modifie).toMatchObject({ ville: "Lyon", antecedentsMedicaux: "Asthme", traitements: "Aucun" });
});
