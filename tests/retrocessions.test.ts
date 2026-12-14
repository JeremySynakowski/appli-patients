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

/** Un cabinet fictif au 14 décembre 2026, avec un remplaçant. */
function cabinet() {
  const { coeur } = coeurSansCode("2026-12-14T09:00:00Z");
  coeur.creerCode("1234");
  coeur.enregistrerPraticien(praticien);
  const sacha = coeur.creerCompte("Sacha Petit", "5678");
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const enTitulaire = () => {
    coeur.deconnecter();
    coeur.deverrouiller("1234");
  };
  /** Une séance de Sacha, facturée par lui ; rend la facture. */
  const factureDeSacha = (date: string, montantCentimes: number) => {
    coeur.deconnecter();
    coeur.deverrouiller("5678", sacha.id);
    const seance = coeur.creerSeance(patientId, { date, motif: "Suivi" });
    const facture = coeur.emettreFacture(seance.id, { reglement: "carte", montantCentimes });
    enTitulaire();
    return facture;
  };
  return { coeur, sacha, patientId, factureDeSacha, enTitulaire };
}

test("70 % par défaut : séances du mois, encaissé et rétrocession", () => {
  const { coeur, sacha, factureDeSacha } = cabinet();
  factureDeSacha("2026-12-03", 6000);
  factureDeSacha("2026-12-04", 5000);
  factureDeSacha("2026-12-05", 4000);
  factureDeSacha("2026-11-30", 9000); // séance d'un autre mois, facturée et réglée en décembre

  expect(coeur.retrocessions("2026-12")).toEqual([
    {
      praticienId: sacha.id,
      nom: "Sacha Petit",
      tauxPourcent: 70,
      nombreSeances: 3,
      encaisseCentimes: 24000,
      retrocessionCentimes: 16800,
    },
  ]);
});

test("l'encaissé suit la date de la facture, réglée à l'émission, pas celle de la séance", () => {
  const { coeur, factureDeSacha } = cabinet();
  factureDeSacha("2026-11-30", 6000);

  const [novembre] = coeur.retrocessions("2026-11");
  const [decembre] = coeur.retrocessions("2026-12");

  expect(novembre).toMatchObject({ nombreSeances: 1, encaisseCentimes: 0, retrocessionCentimes: 0 });
  expect(decembre).toMatchObject({ nombreSeances: 0, encaisseCentimes: 6000, retrocessionCentimes: 4200 });
});

test("une facture annulée est déduite", () => {
  const { coeur, factureDeSacha } = cabinet();
  factureDeSacha("2026-12-03", 6000);
  coeur.annulerFacture(factureDeSacha("2026-12-04", 5000).id);

  expect(coeur.retrocessions("2026-12")[0]).toMatchObject({ encaisseCentimes: 6000, retrocessionCentimes: 4200 });
});

test("le taux se règle par remplaçant et s'applique au mois demandé", () => {
  const { coeur, sacha, factureDeSacha } = cabinet();
  const noa = coeur.creerCompte("Noa Fictif", "9999");
  factureDeSacha("2026-12-03", 5555);

  coeur.reglerRetrocession(sacha.id, 60);

  const [pourSacha, pourNoa] = coeur.retrocessions("2026-12");
  expect(pourSacha).toMatchObject({ tauxPourcent: 60, retrocessionCentimes: 3333 }); // 3333,0 arrondi
  expect(pourNoa).toMatchObject({ praticienId: noa.id, tauxPourcent: 70, nombreSeances: 0, retrocessionCentimes: 0 });
});

test("le taux doit être un entier de 0 à 100, et ne se règle pas pour le titulaire", () => {
  const { coeur, sacha } = cabinet();

  for (const taux of [-1, 101, 12.5, Number.NaN]) {
    expect(() => coeur.reglerRetrocession(sacha.id, taux)).toThrow("0 à 100");
  }
  expect(() => coeur.reglerRetrocession(1, 50)).toThrow("titulaire");
});

test("un remplaçant désactivé n'apparaît que pour les mois où il a travaillé", () => {
  const { coeur, sacha, factureDeSacha } = cabinet();
  factureDeSacha("2026-11-03", 6000);
  coeur.desactiverCompte(sacha.id);

  expect(coeur.retrocessions("2026-11")).toHaveLength(1);
  expect(coeur.retrocessions("2026-10")).toEqual([]);
});

test("réservé au titulaire, mois invalide refusé", () => {
  const { coeur, sacha } = cabinet();
  expect(() => coeur.retrocessions("2026-13")).toThrow("mois");
  expect(() => coeur.retrocessions("novembre")).toThrow("mois");

  coeur.deconnecter();
  coeur.deverrouiller("5678", sacha.id);
  expect(() => coeur.retrocessions("2026-11")).toThrow();
  expect(() => coeur.reglerRetrocession(sacha.id, 100)).toThrow();
});
