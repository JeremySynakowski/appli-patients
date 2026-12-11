import { expect, test } from "vitest";
import { coeurNeuf, coeurSansCode } from "./aide";

const adresse = { adresse: "3 rue des Lilas", codePostal: "69002", ville: "Lyon" };
const noms = (patients: Array<{ nom: string }>) => patients.map((p) => p.nom);

function cabinet() {
  const coeur = coeurNeuf("2026-12-11T09:00:00Z");
  coeur.enregistrerPraticien({
    nom: "Dominique Exemple",
    ...adresse,
    siret: "",
    numeroProfessionnel: "RPPS 10000000000",
    tarifCentimes: 6000,
  });
  const camille = coeur.creerPatient({ nom: "Durand", prenom: "Camille", antecedentsTraumatiques: "Entorse" });
  const noa = coeur.creerPatient({ nom: "Petit", prenom: "Noa" });
  const seance = coeur.creerSeance(camille.id, { date: "2026-12-10", motif: "Suivi" });
  return { coeur, camille, noa, seance };
}

test("un patient archivé quitte la liste et la recherche courantes", () => {
  const { coeur, camille } = cabinet();
  expect(camille.archive).toBe(false);

  coeur.archiverPatient(camille.id);

  expect(noms(coeur.listerPatients())).toEqual(["Petit"]);
  expect(coeur.listerPatients("durand")).toEqual([]);
});

test("un patient archivé reste consultable, avec ses séances, et peut être réactivé", () => {
  const { coeur, camille, seance } = cabinet();
  coeur.archiverPatient(camille.id);

  expect(noms(coeur.listerPatientsArchives())).toEqual(["Durand"]);
  expect(noms(coeur.listerPatientsArchives("cam"))).toEqual(["Durand"]);
  expect(coeur.listerPatientsArchives("noa")).toEqual([]);
  expect(coeur.lirePatient(camille.id)).toEqual({ ...camille, archive: true });
  expect(coeur.listerSeances(camille.id)).toEqual([seance]);

  coeur.reactiverPatient(camille.id);

  expect(coeur.listerPatientsArchives()).toEqual([]);
  expect(noms(coeur.listerPatients())).toEqual(["Durand", "Petit"]);
});

test("modifier la fiche d'un patient archivé ne le réactive pas", () => {
  const { coeur, camille } = cabinet();
  coeur.archiverPatient(camille.id);

  expect(coeur.modifierPatient(camille.id, { nom: "Durand", prenom: "Camille" }).archive).toBe(true);
});

test("un doublon est signalé même si la fiche existante est archivée", () => {
  const { coeur, camille } = cabinet();
  coeur.archiverPatient(camille.id);

  expect(coeur.chercherDoublons({ nom: "Durand", prenom: "Camille" }).map((p) => p.id)).toEqual([camille.id]);
});

test.each(["", "Petit", "Dur"])("la suppression est refusée si la confirmation saisie est « %s »", (saisie) => {
  const { coeur, camille } = cabinet();

  expect(() => coeur.supprimerPatient(camille.id, saisie)).toThrow("saisissez son nom : Durand");
  expect(coeur.lirePatient(camille.id)).toEqual(camille);
});

test("la suppression définitive efface la fiche et les séances, et elles seules", () => {
  const { coeur, camille, noa, seance } = cabinet();
  const autre = coeur.creerSeance(noa.id, { date: "2026-12-09", motif: "Bilan" });

  coeur.supprimerPatient(camille.id, " durand ");

  expect(() => coeur.lirePatient(camille.id)).toThrow("Patient introuvable.");
  expect(coeur.listerSeances(camille.id)).toEqual([]);
  expect(() => coeur.preparerFacture(seance.id)).toThrow("Séance introuvable.");
  expect(coeur.listerSeances(noa.id)).toEqual([autre]);
});

test("les factures, avoirs et règlements du patient supprimé restent inchangés", () => {
  const { coeur, camille, seance } = cabinet();
  const annulee = coeur.emettreFacture(seance.id, { montantCentimes: 6000, ...adresse });
  coeur.annulerFacture(annulee.id);
  const reglee = coeur.emettreFacture(seance.id, { montantCentimes: 5000, ...adresse });
  coeur.enregistrerReglement(reglee.id, { date: "2026-12-11", mode: "carte" });
  const avant = coeur.listerFactures();

  coeur.supprimerPatient(camille.id, "Durand");

  // Seul le lien vers le dossier effacé disparaît.
  expect(coeur.listerFactures()).toEqual(avant.map((f) => ({ ...f, patientId: null, seanceId: null })));
  expect(coeur.compta("2026-12-01", "2026-12-31").encaisse.totalCentimes).toBe(5000);
});

test("rien de tout cela n'est possible quand l'application est verrouillée", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("1234");
  const verrouille = rouvrir();

  expect(() => verrouille.archiverPatient(1)).toThrow("verrouillée");
  expect(() => verrouille.reactiverPatient(1)).toThrow("verrouillée");
  expect(() => verrouille.listerPatientsArchives()).toThrow("verrouillée");
  expect(() => verrouille.supprimerPatient(1, "Durand")).toThrow("verrouillée");
});
