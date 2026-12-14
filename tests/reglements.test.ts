import { expect, test } from "vitest";
import type { ModeReglement } from "../src/coeur";
import { coeurSansCode } from "./aide";

const adresse = { adresse: "3 rue des Lilas", codePostal: "69002", ville: "Lyon" };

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
  const facturer = (montantCentimes = 6000, mode: ModeReglement = "carte") => {
    const seance = coeur.creerSeance(patientId, { date: "2026-12-01", motif: "Suivi" });
    return coeur.emettreFacture(seance.id, { reglement: mode, montantCentimes, ...adresse });
  };
  /** Relance l'application à une autre date. */
  const le = (date: string) => {
    coeur = rouvrir(`${date}T09:00:00Z`);
    coeur.deverrouiller("1234");
    return coeur;
  };
  return { coeur: premier, facturer, le };
}

test("une facture est réglée le jour de son émission : la date et le mode sont notés dessus", () => {
  const { coeur, facturer } = cabinet();

  const facture = facturer(6000, "cheque");

  expect(facture.reglement).toEqual({ date: "2026-12-11", mode: "cheque" });
  expect(coeur.lireFacture(facture.id).reglement).toEqual({ date: "2026-12-11", mode: "cheque" });
});

test.each([
  [undefined, "Indiquez comment la séance a été réglée."],
  [null, "Indiquez comment la séance a été réglée."],
  ["troc", "Choisissez un mode de règlement."],
])("le mode de règlement %o est refusé, et aucun numéro n'est consommé", (mode, message) => {
  const { coeur, facturer } = cabinet();
  const seance = coeur.creerSeance(coeur.creerPatient({ nom: "Martin", prenom: "Léa" }).id, { date: "2026-12-01", motif: "Suivi" });

  expect(() =>
    coeur.emettreFacture(seance.id, { montantCentimes: 6000, ...adresse, reglement: mode as ModeReglement }),
  ).toThrow(message);

  expect(coeur.listerFactures()).toEqual([]);
  expect(facturer().numero).toBe("2026-0001");
});

test("les factures ne sont pas accessibles quand l'application est verrouillée", () => {
  const { coeur, rouvrir } = coeurSansCode();
  coeur.creerCode("1234");
  const verrouille = rouvrir();

  expect(() => verrouille.listerFactures()).toThrow("verrouillée");
  expect(() => verrouille.compta("2026-01-01", "2026-12-31")).toThrow("verrouillée");
});
