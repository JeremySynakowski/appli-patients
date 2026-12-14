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

test("une séance garde, par appareil, une case, une note et une alerte", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();

  const seance = coeur.creerSeance(patientId, {
    date: "2026-12-10",
    motif: "Bilan",
    bilan: {
      [cardio.id]: { coche: true, note: "  Souffle léger  ", alerte: true },
      [pulmonaire.id]: { coche: true },
    },
  });

  expect(seance.bilan).toEqual([
    { appareilId: cardio.id, ras: false, coche: true, note: "Souffle léger", alerte: true },
    { appareilId: pulmonaire.id, ras: false, coche: true, note: "", alerte: false },
  ]);
  expect(coeur.listerSeances(patientId)[0]!.bilan).toEqual(seance.bilan);
});

test("un appareil sans rien de noté n'est pas gardé ; les appareils non cités ne changent pas", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();
  const { id } = coeur.creerSeance(patientId, {
    date: "2026-12-10",
    motif: "Bilan",
    bilan: { [cardio.id]: { note: "À revoir" }, [pulmonaire.id]: { coche: true } },
  });

  const modifiee = coeur.modifierSeance(id, {
    date: "2026-12-10",
    motif: "Bilan",
    bilan: { [pulmonaire.id]: { coche: false, note: "", alerte: false } },
  });

  expect(modifiee.bilan).toEqual([{ appareilId: cardio.id, ras: false, coche: false, note: "À revoir", alerte: false }]);
  // Sans bilan dans la saisie : rien ne change.
  expect(coeur.modifierSeance(id, { date: "2026-12-11", motif: "Bilan" }).bilan).toEqual(modifiee.bilan);
});

test("un point en alerte s'affiche sur le patient jusqu'à ce qu'il soit levé", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();
  const ancienne = coeur.creerSeance(patientId, {
    date: "2026-10-01",
    motif: "Bilan",
    bilan: { [cardio.id]: { note: "Hypertension", alerte: true } },
  });
  const recente = coeur.creerSeance(patientId, {
    date: "2026-12-10",
    motif: "Suivi",
    bilan: { [pulmonaire.id]: { note: "Toux", alerte: true }, [cardio.id]: { note: "Sans alerte" } },
  });
  const autre = coeur.creerPatient({ nom: "Martin", prenom: "Alex" });
  coeur.creerSeance(autre.id, { date: "2026-12-10", motif: "Suivi", bilan: { [cardio.id]: { alerte: true } } });

  expect(coeur.alertesPatient(patientId)).toEqual([
    { seanceId: recente.id, date: "2026-12-10", appareilId: pulmonaire.id, appareil: "Pulmonaire", note: "Toux" },
    { seanceId: ancienne.id, date: "2026-10-01", appareilId: cardio.id, appareil: "Cardio-vasculaire", note: "Hypertension" },
  ]);

  coeur.leverAlerte(ancienne.id, cardio.id);

  expect(coeur.alertesPatient(patientId).map((a) => a.appareil)).toEqual(["Pulmonaire"]);
  // La note de la séance reste.
  expect(coeur.listerSeances(patientId).find((s) => s.id === ancienne.id)!.bilan[0]).toMatchObject({
    note: "Hypertension",
    alerte: false,
  });
  expect(() => coeur.leverAlerte(ancienne.id, cardio.id)).toThrow("déjà levée");
});

test("supprimer la séance ou le patient emporte ses alertes", () => {
  const { coeur, patientId, cardio } = cabinet();
  const seance = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Bilan", bilan: { [cardio.id]: { alerte: true } } });
  expect(coeur.alertesPatient(patientId)).toHaveLength(1);

  coeur.supprimerSeance(seance.id);
  expect(coeur.alertesPatient(patientId)).toEqual([]);

  coeur.creerSeance(patientId, { date: "2026-12-11", motif: "Bilan", bilan: { [cardio.id]: { alerte: true } } });
  coeur.supprimerPatient(patientId, "Durand");
  expect(() => coeur.alertesPatient(patientId)).not.toThrow();
  expect(coeur.alertesPatient(patientId)).toEqual([]);
});

test("un bilan refusé n'écrit rien de la séance", () => {
  const { coeur, patientId } = cabinet();

  expect(() => coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Bilan", bilan: { 999: { coche: true } } })).toThrow(
    "Appareil introuvable",
  );

  expect(coeur.listerSeances(patientId)).toEqual([]);
});

test("le titulaire adapte la liste : ajouter, renommer, déplacer, masquer sans rien perdre", () => {
  const { coeur, patientId, cardio } = cabinet();
  const seance = coeur.creerSeance(patientId, {
    date: "2026-12-10",
    motif: "Bilan",
    bilan: { [cardio.id]: { note: "Souffle", alerte: true } },
  });

  const peau = coeur.creerAppareil("  Peau ");
  coeur.renommerAppareil(cardio.id, "Cœur et vaisseaux");
  coeur.deplacerAppareil(peau.id, -1);
  coeur.masquerAppareil(cardio.id);

  const liste = coeur.listerAppareils();
  expect(liste.at(-2)).toMatchObject({ id: peau.id, nom: "Peau" });
  expect(liste[0]).toEqual({ id: cardio.id, nom: "Cœur et vaisseaux", masque: true });
  // Ce qui a été noté reste, alerte comprise, et peut même être modifié.
  expect(coeur.listerSeances(patientId)[0]!.bilan[0]).toMatchObject({ note: "Souffle", alerte: true });
  expect(coeur.alertesPatient(patientId)[0]!.appareil).toBe("Cœur et vaisseaux");
  expect(coeur.modifierSeance(seance.id, { date: "2026-12-10", motif: "Bilan", bilan: { [cardio.id]: { note: "Revu" } } }).bilan[0]!.note).toBe("Revu");
  // Mais un appareil masqué ne se renseigne plus dans une nouvelle séance.
  expect(() =>
    coeur.creerSeance(patientId, { date: "2026-12-11", motif: "Suivi", bilan: { [cardio.id]: { coche: true } } }),
  ).toThrow("n'est plus proposé");

  coeur.afficherAppareil(cardio.id);
  expect(coeur.listerAppareils()[0]!.masque).toBe(false);
  expect(() => coeur.creerAppareil(" ")).toThrow("Renseignez le nom.");
  expect(() => coeur.renommerAppareil(999, "X")).toThrow("introuvable");
});

test("rien du bilan n'apparaît sur une facture", () => {
  const { coeur, patientId, cardio } = cabinet();
  const seance = coeur.creerSeance(patientId, {
    date: "2026-12-10",
    motif: "Bilan",
    bilan: { [cardio.id]: { coche: true, note: "Arythmie confidentielle", alerte: true } },
  });

  const facture = coeur.emettreFacture(seance.id, { montantCentimes: 6000 });

  expect(JSON.stringify(facture)).not.toMatch(/arythmie|confidentielle|cardio|alerte/i);
  expect(JSON.stringify(coeur.preparerFacture(coeur.creerSeance(patientId, { date: "2026-12-12", motif: "X" }).id))).not.toMatch(/cardio/i);
});

test("un remplaçant renseigne le bilan et lève les alertes, mais ne change pas la liste", () => {
  const { coeur, patientId, cardio } = cabinet();
  const seance = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Bilan", bilan: { [cardio.id]: { alerte: true } } });
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", remplacant.id);

  const sienne = coeur.creerSeance(patientId, { date: "2026-12-14", motif: "Suivi", bilan: { [cardio.id]: { note: "RAS" } } });
  expect(sienne.bilan).toHaveLength(1);
  expect(coeur.listerAppareils()).toHaveLength(10);
  expect(coeur.alertesPatient(patientId)).toHaveLength(1);
  coeur.leverAlerte(seance.id, cardio.id);
  expect(coeur.alertesPatient(patientId)).toEqual([]);
  expect(() => coeur.creerAppareil("Peau")).toThrow();
  expect(() => coeur.masquerAppareil(cardio.id)).toThrow();
  expect(() => coeur.placerAppareil(cardio.id, 1)).toThrow();
  expect(() => coeur.annulerDernierChangementAppareil()).toThrow();
  expect(() => coeur.compterUtilisationsAppareils()).toThrow();
  expect(coeur.synthesePatient(patientId)).toHaveLength(10);
  expect(coeur.historiqueAppareil(patientId, cardio.id)).toHaveLength(2);
});

test("rien sans le code", () => {
  const { coeur, patientId } = cabinet();
  coeur.deconnecter();

  expect(() => coeur.listerAppareils()).toThrow();
  expect(() => coeur.alertesPatient(patientId)).toThrow();
  expect(() => coeur.leverAlerte(1, 1)).toThrow();
});

test("trois états par appareil : « RAS » exclut le reste, un appareil sans ligne n'est pas examiné", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();

  const seance = coeur.creerSeance(patientId, {
    date: "2026-12-10",
    motif: "Bilan",
    bilan: { [cardio.id]: { ras: true, note: "oublié", alerte: true, coche: true }, [pulmonaire.id]: { note: "Toux" } },
  });

  expect(seance.bilan).toEqual([
    { appareilId: cardio.id, ras: true, coche: false, note: "", alerte: false },
    { appareilId: pulmonaire.id, ras: false, coche: false, note: "Toux", alerte: false },
  ]);
  expect(coeur.alertesPatient(patientId)).toEqual([]);
});

test("la synthèse donne le dernier état de chaque appareil, avec sa note et sa date", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();
  coeur.creerSeance(patientId, { date: "2026-10-01", motif: "A", bilan: { [cardio.id]: { note: "Souffle" }, [pulmonaire.id]: { ras: true } } });
  const recente = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "B", bilan: { [cardio.id]: { ras: true } } });

  const synthese = coeur.synthesePatient(patientId);

  expect(synthese).toHaveLength(10);
  expect(synthese[0]).toMatchObject({ appareil: "Cardio-vasculaire", etat: "ras", date: "2026-12-10", seanceId: recente.id });
  expect(synthese[1]).toMatchObject({ appareil: "Pulmonaire", etat: "ras", date: "2026-10-01" });
  expect(synthese[2]).toMatchObject({ appareil: "Digestif", etat: "non_examine", date: null, seanceId: null });
});

test("la synthèse ne montre un appareil masqué que s'il a été noté, et ignore les autres patients", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();
  const autre = coeur.creerPatient({ nom: "Martin", prenom: "Paul" });
  coeur.creerSeance(patientId, { date: "2026-12-10", motif: "A", bilan: { [cardio.id]: { note: "Souffle", alerte: true } } });
  coeur.creerSeance(autre.id, { date: "2026-12-11", motif: "B", bilan: { [pulmonaire.id]: { ras: true } } });
  coeur.masquerAppareil(cardio.id);
  coeur.masquerAppareil(pulmonaire.id);

  const synthese = coeur.synthesePatient(patientId);

  expect(synthese).toHaveLength(9);
  expect(synthese[0]).toMatchObject({ appareil: "Cardio-vasculaire", etat: "a_noter", alerte: true, note: "Souffle" });
  expect(synthese.some((l) => l.appareil === "Pulmonaire")).toBe(false);
});

test("l'historique d'un appareil donne ses passages, du plus récent au plus ancien", () => {
  const { coeur, patientId, cardio } = cabinet();
  const premiere = coeur.creerSeance(patientId, { date: "2026-10-01", motif: "A", bilan: { [cardio.id]: { note: "Souffle", alerte: true } } });
  coeur.creerSeance(patientId, { date: "2026-11-01", motif: "Sans bilan" });
  const derniere = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "C", bilan: { [cardio.id]: { ras: true } } });

  expect(coeur.historiqueAppareil(patientId, cardio.id)).toEqual([
    { seanceId: derniere.id, date: "2026-12-10", etat: "ras", note: "", alerte: false },
    { seanceId: premiere.id, date: "2026-10-01", etat: "a_noter", note: "Souffle", alerte: true },
  ]);
  expect(() => coeur.historiqueAppareil(patientId, 9999)).toThrow("Appareil introuvable.");
});

test("un ancien bilan (case cochée) se relit comme « à noter »", () => {
  const { coeur, patientId, cardio } = cabinet();
  coeur.creerSeance(patientId, { date: "2026-10-01", motif: "A", bilan: { [cardio.id]: { coche: true } } });

  expect(coeur.synthesePatient(patientId)[0]).toMatchObject({ etat: "a_noter", note: "", alerte: false });
});

test("on place un appareil à un rang, on compte ses usages, on annule le dernier geste", () => {
  const { coeur, patientId, cardio, pulmonaire } = cabinet();
  coeur.creerSeance(patientId, { date: "2026-10-01", motif: "A", bilan: { [cardio.id]: { ras: true }, [pulmonaire.id]: { ras: true } } });
  coeur.creerSeance(patientId, { date: "2026-11-01", motif: "B", bilan: { [cardio.id]: { note: "x" } } });

  expect(coeur.compterUtilisationsAppareils()).toMatchObject({ [cardio.id]: 2, [pulmonaire.id]: 1 });
  expect(Object.values(coeur.compterUtilisationsAppareils())).toHaveLength(10);

  coeur.placerAppareil(cardio.id, 3);
  expect(coeur.listerAppareils().map((a) => a.nom).slice(0, 4)).toEqual(["Pulmonaire", "Digestif", "Urinaire", "Cardio-vasculaire"]);
  expect(() => coeur.placerAppareil(cardio.id, 10)).toThrow("Place inconnue.");

  const nouveau = coeur.creerAppareil("Peau", 0);
  expect(coeur.listerAppareils()[0]!.nom).toBe("Peau");
  coeur.renommerAppareil(nouveau.id, "Dermatologique");

  expect(coeur.annulerDernierChangementAppareil()).toBe("Renommage de « Peau »");
  expect(coeur.listerAppareils()[0]!.nom).toBe("Peau");
  expect(coeur.annulerDernierChangementAppareil()).toBe("Ajout de « Peau »");
  expect(coeur.listerAppareils().find((a) => a.id === nouveau.id)!.masque).toBe(true);
  expect(coeur.annulerDernierChangementAppareil()).toBe("Déplacement de « Cardio-vasculaire »");
  // L'ordre d'origine est rendu ; l'appareil ajouté, masqué, reste en fin de liste.
  expect(coeur.listerAppareils()[0]!.nom).toBe("Cardio-vasculaire");
  expect(coeur.listerAppareils().at(-1)!.nom).toBe("Peau");
  expect(coeur.annulerDernierChangementAppareil()).toBeNull();
});
