import { expect, test } from "vitest";
import { coeurAncien, coeurSansCode } from "./aide";

const praticien = {
  nom: "Dominique Exemple",
  adresse: "1 place Fictive",
  codePostal: "69001",
  ville: "Lyon",
  siret: "",
  numeroProfessionnel: "RPPS 10000000000",
  tarifCentimes: 6000,
};

/** Une famille fictive, au 14 décembre 2026. */
function famille() {
  const { coeur } = coeurSansCode("2026-12-14T09:00:00Z");
  coeur.creerCode("1234");
  coeur.enregistrerPraticien(praticien);
  const creer = (prenom: string, nom = "Petit") => coeur.creerPatient({ nom, prenom, ville: "Lyon" }).id;
  return { coeur, alix: creer("Alix"), noa: creer("Noa"), eli: creer("Eli"), sam: creer("Sam", "Martin") };
}

test("un lien parent est visible sur les deux fiches, dans le bon sens", () => {
  const { coeur, alix, noa } = famille();

  coeur.lierPatients(noa, alix, "parent"); // depuis la fiche de Noa : Alix est son parent

  expect(coeur.listerLiens(noa)).toEqual([
    { id: 1, autreId: alix, autreNom: "Alix Petit", autreArchive: false, relation: "parent" },
  ]);
  expect(coeur.listerLiens(alix)).toEqual([
    { id: 1, autreId: noa, autreNom: "Noa Petit", autreArchive: false, relation: "enfant" },
  ]);
});

test("on peut relier depuis la fiche du parent comme depuis celle de l'enfant", () => {
  const { coeur, alix, noa } = famille();

  coeur.lierPatients(alix, noa, "enfant");

  expect(coeur.listerLiens(noa)[0]!.relation).toBe("parent");
  expect(coeur.listerLiens(alix)[0]!.relation).toBe("enfant");
});

test("conjoint, frère ou sœur : sans sens, identiques des deux côtés", () => {
  const { coeur, alix, noa, eli, sam } = famille();

  coeur.lierPatients(alix, sam, "conjoint");
  coeur.lierPatients(eli, noa, "fratrie");

  expect(coeur.listerLiens(sam).map((l) => [l.autreNom, l.relation])).toEqual([["Alix Petit", "conjoint"]]);
  expect(coeur.listerLiens(alix).map((l) => [l.autreNom, l.relation])).toEqual([["Sam Martin", "conjoint"]]);
  expect(coeur.listerLiens(noa).map((l) => [l.autreNom, l.relation])).toEqual([["Eli Petit", "fratrie"]]);
  expect(coeur.listerLiens(eli).map((l) => [l.autreNom, l.relation])).toEqual([["Noa Petit", "fratrie"]]);
});

test("« recommandé par » est orienté : l'autre fiche affiche « a recommandé »", () => {
  const { coeur, alix, sam } = famille();

  coeur.lierPatients(sam, alix, "recommande_par");

  expect(coeur.listerLiens(sam).map((l) => [l.autreNom, l.relation])).toEqual([["Alix Petit", "recommande_par"]]);
  expect(coeur.listerLiens(alix).map((l) => [l.autreNom, l.relation])).toEqual([["Sam Martin", "a_recommande"]]);
});

test("une même fiche porte plusieurs liens, rangés par nature", () => {
  const { coeur, alix, noa, eli, sam } = famille();
  coeur.lierPatients(alix, sam, "conjoint");
  coeur.lierPatients(alix, noa, "enfant");
  coeur.lierPatients(alix, eli, "enfant");

  expect(coeur.listerLiens(alix).map((l) => [l.autreNom, l.relation])).toEqual([
    ["Noa Petit", "enfant"],
    ["Eli Petit", "enfant"],
    ["Sam Martin", "conjoint"],
  ]);
});

test("les liens absurdes ou en double sont refusés", () => {
  const { coeur, alix, noa } = famille();
  coeur.lierPatients(noa, alix, "parent");

  expect(() => coeur.lierPatients(alix, alix, "conjoint")).toThrow("elle-même");
  expect(() => coeur.lierPatients(noa, alix, "parent")).toThrow("déjà reliées");
  expect(() => coeur.lierPatients(alix, noa, "enfant")).toThrow("déjà reliées");
  expect(() => coeur.lierPatients(alix, noa, "parent")).toThrow("inverse");
  coeur.lierPatients(alix, noa, "conjoint");
  expect(() => coeur.lierPatients(noa, alix, "conjoint")).toThrow("déjà reliées");
  expect(() => coeur.lierPatients(alix, 999, "conjoint")).toThrow("introuvable");
  expect(() => coeur.lierPatients(alix, noa, "cousin" as never)).toThrow("nature du lien");
  expect(coeur.listerLiens(alix)).toHaveLength(2);
});

test("supprimer un lien le retire des deux fiches, sans toucher aux fiches", () => {
  const { coeur, alix, noa } = famille();
  coeur.lierPatients(noa, alix, "parent");

  coeur.supprimerLien(1);

  expect(coeur.listerLiens(alix)).toEqual([]);
  expect(coeur.listerLiens(noa)).toEqual([]);
  expect(coeur.listerPatients()).toHaveLength(4);
  expect(() => coeur.supprimerLien(1)).toThrow("introuvable");
});

test("la suppression définitive d'un patient efface ses liens, et eux seuls", () => {
  const { coeur, alix, noa, eli, sam } = famille();
  coeur.lierPatients(noa, alix, "parent");
  coeur.lierPatients(eli, alix, "parent");
  coeur.lierPatients(noa, eli, "fratrie");
  coeur.lierPatients(sam, noa, "recommande_par");

  coeur.supprimerPatient(alix, "Petit");

  expect(coeur.listerLiens(noa).map((l) => [l.autreNom, l.relation])).toEqual([
    ["Eli Petit", "fratrie"],
    ["Sam Martin", "a_recommande"],
  ]);
  expect(coeur.listerLiens(eli).map((l) => l.autreNom)).toEqual(["Noa Petit"]);
});

test("archiver un patient garde ses liens, signalés", () => {
  const { coeur, alix, noa } = famille();
  coeur.lierPatients(noa, alix, "parent");

  coeur.archiverPatient(alix);

  expect(coeur.listerLiens(noa)[0]).toMatchObject({ autreNom: "Alix Petit", autreArchive: true });
});

test("la facture d'un enfant peut être adressée à un parent lié, qui reste proposé sur le projet", () => {
  const { coeur, alix, noa, sam } = famille();
  coeur.lierPatients(noa, alix, "parent");
  coeur.lierPatients(noa, sam, "recommande_par");
  const seance = coeur.creerSeance(noa, { date: "2026-12-10", motif: "Lombalgie secrète" });

  const projet = coeur.preparerFacture(seance.id);
  expect(projet.destinataire.nom).toBe("Noa Petit");
  expect(projet.parents).toEqual([
    { patientId: alix, nom: "Alix Petit", adresse: "", codePostal: "", ville: "Lyon" },
  ]);

  const facture = coeur.emettreFacture(seance.id, { reglement: "carte", montantCentimes: 6000, ville: "Lyon", destinataireId: alix });

  expect(facture.destinataire).toEqual({ nom: "Alix Petit", adresse: "", codePostal: "", ville: "Lyon" });
  expect(facture.patient).toBe("Noa Petit");
  expect(JSON.stringify(facture)).not.toMatch(/secrète|recommand/i);
});

test("seul un parent lié peut recevoir la facture", () => {
  const { coeur, alix, noa, eli, sam } = famille();
  coeur.lierPatients(noa, alix, "parent");
  coeur.lierPatients(noa, eli, "fratrie");
  const seance = coeur.creerSeance(noa, { date: "2026-12-10", motif: "Suivi" });

  for (const mauvais of [eli, sam, noa, 999]) {
    expect(() => coeur.emettreFacture(seance.id, { reglement: "carte", montantCentimes: 6000, destinataireId: mauvais })).toThrow(
      "pas un parent lié",
    );
  }
  expect(coeur.listerFactures()).toEqual([]);
});

test("les valeurs « responsable légal » d'une ancienne fiche sont conservées à chaque modification", () => {
  const coeur = coeurAncien(`INSERT INTO patient (id, nom, prenom, date_naissance, adresse, code_postal, ville,
      telephone, email, profession, antecedents, responsable_nom, responsable_prenom, responsable_telephone)
    VALUES (1, 'Petit', 'Noa', '', '', '', '', '', '', '', '', 'Petit', 'Alix', '06 11 11 11 11')`);

  coeur.modifierPatient(1, { nom: "Petit", prenom: "Noa", ville: "Lyon" });

  expect(coeur.lirePatient(1)).toMatchObject({
    ville: "Lyon",
    responsableNom: "Petit",
    responsablePrenom: "Alix",
    responsableTelephone: "06 11 11 11 11",
  });
});

test("rien sans le code", () => {
  const { coeur, alix, noa } = famille();
  coeur.deconnecter();

  expect(() => coeur.lierPatients(alix, noa, "conjoint")).toThrow();
  expect(() => coeur.listerLiens(alix)).toThrow();
  expect(() => coeur.supprimerLien(1)).toThrow();
});
