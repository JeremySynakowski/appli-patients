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
  const enfant = coeur.creerTypeSeance({ nom: "Enfant", tarifCentimes: 4500 });
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille", ville: "Lyon" });
  const seance = (typeId?: number) =>
    coeur.creerSeance(patientId, { date: "2026-12-14", motif: "Lombalgie secrète", typeId });
  return { coeur, enfant, patientId, seance };
}

test("émet la facture au tarif proposé et la règle du jour, comme les deux opérations séparées", () => {
  const { coeur, enfant, seance } = cabinet();
  const rapide = coeur.facturerEtEncaisser(seance(enfant.id).id, "cheque");
  const separee = coeur.emettreFacture(seance(enfant.id).id, { montantCentimes: 4500, ville: "Lyon" });
  coeur.enregistrerReglement(separee.id, { date: "2026-12-14", mode: "cheque" });

  expect(rapide).toMatchObject({ numero: "2026-0001", montantCentimes: 4500, reglement: { date: "2026-12-14", mode: "cheque" } });
  const { id: _, numero: __, seanceId: ___, ...a } = rapide;
  const { id: _2, numero: _3, seanceId: _4, ...b } = coeur.lireFacture(separee.id);
  expect(a).toEqual(b);
  expect(coeur.facturesEnAttente()).toEqual([]);
});

test("sans type, le tarif du praticien ; la séance est ensuite facturée", () => {
  const { coeur, patientId, seance } = cabinet();
  const id = seance().id;

  const facture = coeur.facturerEtEncaisser(id, "especes");

  expect(facture.montantCentimes).toBe(6000);
  expect(coeur.facturesDesSeances(patientId)).toEqual([{ id: facture.id, numero: "2026-0001", seanceId: id }]);
  expect(() => coeur.facturerEtEncaisser(id, "especes")).toThrow("déjà été facturée");
});

test("un mode invalide ne laisse ni facture ni numéro perdu", () => {
  const { coeur, seance } = cabinet();
  const id = seance().id;

  expect(() => coeur.facturerEtEncaisser(id, "troc" as never)).toThrow("mode de règlement");

  expect(coeur.listerFactures()).toEqual([]);
  expect(coeur.facturerEtEncaisser(id, "carte").numero).toBe("2026-0001");
});

test("les règles de la facture s'appliquent : informations professionnelles, séance inconnue", () => {
  const { coeur: vide } = (() => {
    const { coeur } = coeurSansCode("2026-12-14T09:00:00Z");
    coeur.creerCode("1234");
    const { id } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
    coeur.creerSeance(id, { date: "2026-12-14", motif: "Suivi" });
    return { coeur };
  })();

  expect(() => vide.facturerEtEncaisser(1, "cheque")).toThrow("informations professionnelles");
  expect(() => vide.facturerEtEncaisser(99, "cheque")).toThrow("Séance introuvable");
  expect(vide.listerFactures()).toEqual([]);
});

test("un remplaçant facture et encaisse ses propres séances, pas celles des autres", () => {
  const { coeur, patientId, seance } = cabinet();
  const duTitulaire = seance().id;
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", remplacant.id);
  const sienne = coeur.creerSeance(patientId, { date: "2026-12-14", motif: "Suivi" }).id;

  expect(() => coeur.facturerEtEncaisser(duTitulaire, "cheque")).toThrow("Un remplaçant ne facture que ses propres séances.");
  const facture = coeur.facturerEtEncaisser(sienne, "especes");

  expect(facture.remplacant).toBe("Sacha Petit");
  expect(facture.reglement).toEqual({ date: "2026-12-14", mode: "especes" });
});

test("le règlement se note dès l'émission, avec le mode choisi, ou reste en attente", () => {
  const { coeur, seance } = cabinet();

  const reglee = coeur.emettreFacture(seance().id, { montantCentimes: 6000, reglement: "carte" });
  const attente = coeur.emettreFacture(seance().id, { montantCentimes: 6000, reglement: null });
  const sans = coeur.emettreFacture(seance().id, { montantCentimes: 6000 });

  expect(reglee.reglement).toEqual({ date: "2026-12-14", mode: "carte" });
  expect(attente.reglement).toBeNull();
  expect(sans.reglement).toBeNull();
  expect(coeur.facturesEnAttente().map((f) => f.numero)).toEqual([sans.numero, attente.numero]);
});

test("un mode de règlement inconnu refuse l'émission : aucune facture, aucun numéro consommé", () => {
  const { coeur, seance } = cabinet();
  const id = seance().id;

  expect(() => coeur.emettreFacture(id, { montantCentimes: 6000, reglement: "troc" as never })).toThrow("mode de règlement");

  expect(coeur.listerFactures()).toEqual([]);
  expect(coeur.emettreFacture(id, { montantCentimes: 6000 }).numero).toBe("2026-0001");
});

test("le règlement d'un remplaçant compte dans sa rétrocession", () => {
  const { coeur, patientId } = cabinet();
  const remplacant = coeur.creerCompte("Sacha Petit", "5678");
  coeur.deconnecter();
  coeur.deverrouiller("5678", remplacant.id);
  const sienne = coeur.creerSeance(patientId, { date: "2026-12-14", motif: "Suivi" }).id;
  coeur.emettreFacture(sienne, { montantCentimes: 6000, reglement: "virement" });
  coeur.deconnecter();
  coeur.deverrouiller("1234");

  expect(coeur.retrocessions("2026-12")[0]).toMatchObject({ nom: "Sacha Petit", encaisseCentimes: 6000 });
});
