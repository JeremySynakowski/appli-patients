import { expect, test } from "vitest";
import { empreinte } from "../src/coeur/codes";
import { migrations } from "../src/coeur/migrations";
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

/** Un cabinet fictif au 14 décembre 2026. */
function cabinet() {
  const { coeur } = coeurSansCode("2026-12-14T09:00:00Z");
  coeur.creerCode("1234");
  coeur.enregistrerPraticien(praticien);
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const [cardio, pulmonaire] = coeur.listerAppareils();
  return { coeur, patientId, cardio: cardio!, pulmonaire: pulmonaire! };
}

test("la liste livrée comporte les appareils attendus, dans l'ordre", () => {
  const { coeur } = cabinet();

  expect(coeur.listerAppareils().map((a) => a.nom)).toEqual([
    "Cardio-vasculaire",
    "Pulmonaire",
    "Digestif",
    "Urinaire",
    "Gynécologique",
    "ORL",
    "Neurologique",
    "Ostéo-articulaire",
    "Endocrinien",
    "Sommeil et psychisme",
  ]);
});

test("une fiche garde, par appareil, une case et un commentaire", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();

  coeur.enregistrerAntecedentsAppareils(patientId, {
    [cardio.id]: { coche: true, note: "  Souffle léger  " },
    [pulmonaire.id]: { coche: true },
  });

  const lignes = coeur.lireAntecedentsAppareils(patientId);
  expect(lignes).toHaveLength(10);
  expect(lignes[0]).toEqual({ appareilId: cardio.id, appareil: "Cardio-vasculaire", masque: false, coche: true, note: "Souffle léger" });
  expect(lignes[1]).toMatchObject({ coche: true, note: "" });
  expect(lignes[2]).toMatchObject({ coche: false, note: "" });
});

test("un commentaire seul coche l'appareil ; une ligne vide n'est pas gardée ; les non cités ne changent pas", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();
  coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { note: "À revoir" }, [pulmonaire.id]: { coche: true } });

  coeur.enregistrerAntecedentsAppareils(patientId, { [pulmonaire.id]: { coche: false, note: "" } });

  const lignes = coeur.lireAntecedentsAppareils(patientId);
  expect(lignes[0]).toMatchObject({ coche: true, note: "À revoir" });
  expect(lignes[1]).toMatchObject({ coche: false, note: "" });
});

test("les antécédents d'un patient ne se mélangent pas avec ceux d'un autre", () => {
  const { coeur, patientId, cardio } = cabinet();
  const autre = coeur.creerPatient({ nom: "Martin", prenom: "Alex" });
  coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { coche: true } });

  expect(coeur.lireAntecedentsAppareils(autre.id)[0]!.coche).toBe(false);
});

test("un enregistrement refusé n'écrit rien", () => {
  const { coeur, patientId, cardio } = cabinet();

  expect(() => coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { coche: true }, 999: { coche: true } })).toThrow(
    "Appareil introuvable",
  );
  expect(() => coeur.enregistrerAntecedentsAppareils(999, { [cardio.id]: { coche: true } })).toThrow("Patient introuvable");

  expect(coeur.lireAntecedentsAppareils(patientId)[0]!.coche).toBe(false);
});

test("supprimer le patient emporte ses antécédents par appareil", () => {
  const { coeur, patientId, cardio } = cabinet();
  coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { coche: true, note: "Souffle" } });

  coeur.supprimerPatient(patientId, "Durand");

  expect(coeur.compterUtilisationsAppareils()[cardio.id] ?? 0).toBe(0);
});

test("le titulaire adapte la liste : ajouter, renommer, déplacer, masquer sans rien perdre", () => {
  const { coeur, patientId, cardio } = cabinet();
  coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { note: "Souffle" } });

  const peau = coeur.creerAppareil("  Peau ");
  coeur.renommerAppareil(cardio.id, "Cœur et vaisseaux");
  coeur.deplacerAppareil(peau.id, -1);
  coeur.masquerAppareil(cardio.id);

  const liste = coeur.listerAppareils();
  expect(liste.at(-2)).toMatchObject({ id: peau.id, nom: "Peau" });
  expect(liste[0]).toEqual({ id: cardio.id, nom: "Cœur et vaisseaux", masque: true });
  // Ce qui a été noté reste visible et modifiable ; un appareil masqué sans rien n'est plus proposé.
  expect(coeur.lireAntecedentsAppareils(patientId)[0]).toMatchObject({ appareil: "Cœur et vaisseaux", masque: true, note: "Souffle" });
  coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { note: "Revu" } });
  expect(coeur.lireAntecedentsAppareils(patientId)[0]!.note).toBe("Revu");
  const autre = coeur.creerPatient({ nom: "Martin", prenom: "Alex" });
  expect(coeur.lireAntecedentsAppareils(autre.id).some((l) => l.appareilId === cardio.id)).toBe(false);
  expect(() => coeur.enregistrerAntecedentsAppareils(autre.id, { [cardio.id]: { coche: true } })).toThrow("n'est plus proposé");

  coeur.afficherAppareil(cardio.id);
  expect(coeur.listerAppareils()[0]!.masque).toBe(false);
  expect(() => coeur.creerAppareil(" ")).toThrow("Renseignez le nom.");
  expect(() => coeur.renommerAppareil(999, "X")).toThrow("introuvable");
});

test("on compte les fiches où chaque appareil est coché", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();
  const autre = coeur.creerPatient({ nom: "Martin", prenom: "Alex" });
  coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { coche: true }, [pulmonaire.id]: { note: "Toux" } });
  coeur.enregistrerAntecedentsAppareils(autre.id, { [cardio.id]: { coche: true } });

  const nombres = coeur.compterUtilisationsAppareils();

  expect(nombres[cardio.id]).toBe(2);
  expect(nombres[pulmonaire.id]).toBe(1);
});

test("rien des antécédents par appareil n'apparaît sur une facture", () => {
  const { coeur, patientId, cardio } = cabinet();
  coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { coche: true, note: "Arythmie confidentielle" } });
  const seance = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi" });

  const facture = coeur.emettreFacture(seance.id, { reglement: "carte", montantCentimes: 6000 });

  expect(JSON.stringify(facture)).not.toMatch(/arythmie|confidentielle|cardio/i);
  expect(JSON.stringify(coeur.preparerFacture(coeur.creerSeance(patientId, { date: "2026-12-12", motif: "X" }).id))).not.toMatch(/cardio/i);
});

test("un remplaçant renseigne les antécédents d'un patient, mais ne change pas la liste", () => {
  const { coeur, patientId, cardio } = cabinet();
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", remplacant.id);

  coeur.enregistrerAntecedentsAppareils(patientId, { [cardio.id]: { note: "Toux" } });

  expect(coeur.lireAntecedentsAppareils(patientId)[0]).toMatchObject({ coche: true, note: "Toux" });
  expect(coeur.listerAppareils()).toHaveLength(10);
  expect(() => coeur.creerAppareil("Peau")).toThrow();
  expect(() => coeur.masquerAppareil(cardio.id)).toThrow();
  expect(() => coeur.placerAppareil(cardio.id, 1)).toThrow();
  expect(() => coeur.annulerDernierChangementAppareil()).toThrow();
  expect(() => coeur.compterUtilisationsAppareils()).toThrow();
});

test("rien sans le code", () => {
  const { coeur, patientId } = cabinet();
  coeur.deconnecter();

  expect(() => coeur.lireAntecedentsAppareils(patientId)).toThrow();
  expect(() => coeur.enregistrerAntecedentsAppareils(patientId, {})).toThrow();
});

test("les anciens bilans deviennent des antécédents : la dernière note « à noter » de chaque appareil", () => {
  // Le schéma tel qu'il était avant les antécédents par appareil (dernière migration exclue).
  const coeur = coeurAncien(
    `INSERT INTO patient (id, nom, prenom, date_naissance, adresse, code_postal, ville, telephone, email,
       profession, antecedents_medicaux, responsable_nom, responsable_prenom, responsable_telephone)
     VALUES (1, 'Durand', 'Camille', '', '', '', '', '', '', '', '', '', '', '');
     INSERT INTO utilisateur (id, nom, code_empreinte) VALUES (1, '', '${empreinte("1234")}');
     INSERT INTO seance (id, patient_id, date, motif, compte_rendu, praticien_id) VALUES
       (1, 1, '2026-10-01', 'A', '', 1), (2, 1, '2026-12-01', 'B', '', 1);
     INSERT INTO bilan (seance_id, appareil_id, coche, note, alerte, ras) VALUES
       (1, 1, 0, 'Ancienne note', 1, 0), (2, 1, 0, 'Note récente', 0, 0),
       (1, 2, 0, '', 0, 1), (2, 3, 1, '', 0, 0);`,
    migrations.findIndex((m) => m.includes("CREATE TABLE antecedent_appareil")),
  );

  coeur.deverrouiller("1234");
  const lignes = coeur.lireAntecedentsAppareils(1);

  expect(lignes[0]).toMatchObject({ coche: true, note: "Note récente" });
  expect(lignes[1]).toMatchObject({ coche: false, note: "" });
  expect(lignes[2]).toMatchObject({ coche: true, note: "" });
});
