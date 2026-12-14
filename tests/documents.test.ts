import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ouvrirCoeur, type Coeur, type Coffre } from "../src/coeur";
import { tailleMaximale } from "../src/coeur/documents";
import { coeurSansCode } from "./aide";

const marqueur = "MARQUEUR-CONFIDENTIEL-4821";
const pdf = Buffer.from(`%PDF-1.4\n% ${marqueur}\n%%EOF\n`);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("image fictive")]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("photo fictive")]);

let dossierFichiers: string;
beforeEach(() => {
  dossierFichiers = mkdtempSync(join(tmpdir(), "appli-fichiers-"));
});
afterEach(() => rmSync(dossierFichiers, { recursive: true, force: true }));

/** Un fichier fictif sur le disque, comme s'il avait été choisi dans la boîte de dialogue. */
function fichier(nom: string, contenu: Buffer | string): string {
  const chemin = join(dossierFichiers, nom);
  writeFileSync(chemin, contenu);
  return chemin;
}

/** Un cabinet fictif au 14 décembre 2026. */
function cabinet() {
  const { coeur, dossier } = coeurSansCode("2026-12-14T09:00:00Z");
  coeur.creerCode("1234");
  const { id: patientId } = coeur.creerPatient({ nom: "Durand", prenom: "Camille" });
  const seance = coeur.creerSeance(patientId, { date: "2026-12-10", motif: "Suivi" });
  const enRemplacant = () => {
    const remplacant = coeur.creerCompte("Sacha Petit", "5678");
    coeur.deconnecter();
    coeur.deverrouiller("5678", remplacant.id);
    return remplacant;
  };
  const enTitulaire = () => {
    coeur.deconnecter();
    coeur.deverrouiller("1234");
  };
  return { coeur, dossier, patientId, seance, enRemplacant, enTitulaire };
}

test("joint un PDF et des images à un patient, listés du plus récent au plus ancien", () => {
  const { coeur, patientId } = cabinet();

  const premier = coeur.joindreDocument(patientId, fichier("ordonnance.pdf", pdf));
  const second = coeur.joindreDocument(patientId, fichier("radio.png", png));
  const troisieme = coeur.joindreDocument(patientId, fichier("photo.JPG", jpeg));

  expect(premier).toEqual({
    id: premier.id,
    patientId,
    seanceId: null,
    nom: "ordonnance.pdf",
    taille: pdf.length,
    ajouteLe: "2026-12-14T09:00:00.000Z",
    praticienId: 1,
    praticienNom: "Titulaire",
  });
  expect(coeur.listerDocuments(patientId).map((d) => d.id)).toEqual([troisieme.id, second.id, premier.id]);
});

test("un document se rattache facultativement à une séance de ce patient seulement", () => {
  const { coeur, patientId, seance } = cabinet();
  const autre = coeur.creerPatient({ nom: "Martin", prenom: "Alex" });
  const seanceAutre = coeur.creerSeance(autre.id, { date: "2026-12-10", motif: "Suivi" });

  expect(coeur.joindreDocument(patientId, fichier("bilan.pdf", pdf), seance.id).seanceId).toBe(seance.id);
  expect(() => coeur.joindreDocument(patientId, fichier("bilan.pdf", pdf), seanceAutre.id)).toThrow(
    "pas celle de ce patient",
  );
  expect(() => coeur.joindreDocument(patientId, fichier("bilan.pdf", pdf), 999)).toThrow("Séance introuvable");
});

test("la séance effacée, le document reste au patient", () => {
  const { coeur, patientId, seance } = cabinet();
  coeur.joindreDocument(patientId, fichier("bilan.pdf", pdf), seance.id);

  coeur.supprimerSeance(seance.id);

  expect(coeur.listerDocuments(patientId).map((d) => d.seanceId)).toEqual([null]);
});

test("seuls les PDF et images vraies sont acceptés, quelle que soit l'extension annoncée", () => {
  const { coeur, patientId } = cabinet();
  const refus = "n'est pas un PDF ou une image";

  expect(() => coeur.joindreDocument(patientId, fichier("script.exe", "MZ programme"))).toThrow(refus);
  expect(() => coeur.joindreDocument(patientId, fichier("faux.pdf", "du texte"))).toThrow(refus);
  expect(() => coeur.joindreDocument(patientId, fichier("deguise.pdf", png))).toThrow(refus);
  expect(() => coeur.joindreDocument(patientId, fichier("vide.png", ""))).toThrow(refus);
  expect(coeur.listerDocuments(patientId)).toEqual([]);
});

test("la taille d'un fichier est limitée", () => {
  const { coeur, patientId } = cabinet();
  const gros = Buffer.concat([pdf, Buffer.alloc(tailleMaximale)]);
  const limite = Buffer.concat([pdf, Buffer.alloc(tailleMaximale - pdf.length)]);

  expect(() => coeur.joindreDocument(patientId, fichier("gros.pdf", gros))).toThrow("dépasse 10 Mo");
  expect(coeur.joindreDocument(patientId, fichier("limite.pdf", limite)).taille).toBe(tailleMaximale);
});

test("fichier introuvable, dossier ou patient inconnu : refusés", () => {
  const { coeur, patientId } = cabinet();

  expect(() => coeur.joindreDocument(patientId, join(dossierFichiers, "absent.pdf"))).toThrow("introuvable");
  expect(() => coeur.joindreDocument(patientId, dossierFichiers)).toThrow("introuvable");
  expect(() => coeur.joindreDocument(999, fichier("a.pdf", pdf))).toThrow("introuvable");
});

test("renommer garde l'extension et refuse les noms qui désignent un chemin", () => {
  const { coeur, patientId } = cabinet();
  const { id } = coeur.joindreDocument(patientId, fichier("scan0001.pdf", pdf));

  coeur.renommerDocument(id, "  Ordonnance de décembre ");
  expect(coeur.listerDocuments(patientId)[0]!.nom).toBe("Ordonnance de décembre.pdf");
  coeur.renommerDocument(id, "Radio.PDF");
  expect(coeur.listerDocuments(patientId)[0]!.nom).toBe("Radio.PDF");
  for (const mauvais of ["", "  ", ".pdf", "../secret", "a\\b", "a:b"]) {
    expect(() => coeur.renommerDocument(id, mauvais)).toThrow();
  }
  expect(() => coeur.renommerDocument(999, "x")).toThrow("introuvable");
});

test("retirer un document l'efface du fichier de données, pas seulement de la liste", () => {
  const { coeur, dossier, patientId } = cabinet();
  const { id } = coeur.joindreDocument(patientId, fichier("ordonnance.pdf", pdf));
  const base = () => readFileSync(join(dossier, "cabinet.db")).toString("latin1");
  expect(base()).toContain(marqueur);

  coeur.retirerDocument(id);

  expect(coeur.listerDocuments(patientId)).toEqual([]);
  expect(base()).not.toContain(marqueur);
});

test("la suppression définitive d'un patient efface ses documents, du fichier de données aussi", () => {
  const { coeur, dossier, patientId, seance } = cabinet();
  coeur.joindreDocument(patientId, fichier("ordonnance.pdf", pdf), seance.id);
  const autre = coeur.creerPatient({ nom: "Martin", prenom: "Alex" });
  coeur.joindreDocument(autre.id, fichier("radio.png", png));

  coeur.supprimerPatient(patientId, "Durand");

  expect(readFileSync(join(dossier, "cabinet.db")).toString("latin1")).not.toContain(marqueur);
  expect(coeur.listerDocuments(autre.id)).toHaveLength(1);
});

test("archiver un patient garde ses documents", () => {
  const { coeur, patientId } = cabinet();
  coeur.joindreDocument(patientId, fichier("ordonnance.pdf", pdf));

  coeur.archiverPatient(patientId);

  expect(coeur.listerDocuments(patientId)).toHaveLength(1);
});

test("on ouvre une copie du fichier, dans le dossier de données, effacée à la fermeture", () => {
  const { coeur, dossier, patientId } = cabinet();
  const { id } = coeur.joindreDocument(patientId, fichier("ordonnance.pdf", pdf));

  const chemin = coeur.extraireDocument(id);

  expect(chemin).toBe(join(dossier, "ouverts", `${id}-ordonnance.pdf`));
  expect(readFileSync(chemin)).toEqual(pdf);
  coeur.fermer();
  expect(() => readdirSync(join(dossier, "ouverts"))).toThrow();
});

test("un remplaçant joint et ouvre, mais ne renomme ni ne retire les documents d'un autre", () => {
  const { coeur, patientId, enRemplacant, enTitulaire } = cabinet();
  const dutitulaire = coeur.joindreDocument(patientId, fichier("ordonnance.pdf", pdf));
  const remplacant = enRemplacant();

  const sien = coeur.joindreDocument(patientId, fichier("radio.png", png));
  expect(sien.praticienNom).toBe("Sacha Petit");
  expect(coeur.listerDocuments(patientId)).toHaveLength(2);
  expect(coeur.extraireDocument(dutitulaire.id)).toContain("ordonnance.pdf");
  expect(() => coeur.renommerDocument(dutitulaire.id, "x")).toThrow("auteur et le titulaire");
  expect(() => coeur.retirerDocument(dutitulaire.id)).toThrow("auteur et le titulaire");
  coeur.renommerDocument(sien.id, "Radio du genou");
  enTitulaire();
  coeur.retirerDocument(sien.id);

  expect(remplacant.nom).toBe("Sacha Petit");
  expect(coeur.listerDocuments(patientId).map((d) => d.id)).toEqual([dutitulaire.id]);
});

test("rien sans le code", () => {
  const { coeur, patientId } = cabinet();
  const chemin = fichier("a.pdf", pdf);
  coeur.deconnecter();

  expect(() => coeur.listerDocuments(patientId)).toThrow();
  expect(() => coeur.joindreDocument(patientId, chemin)).toThrow();
  expect(() => coeur.extraireDocument(1)).toThrow();
});

// --- Sauvegarde et restauration -----------------------------------------------------------------

const motDePasse = "tournesol-bleu-42";
const coffreDuPoste = (poste: string): Coffre => ({
  proteger: (secret) => `${poste}:${secret.toString("base64")}`,
  reveler: (protege) => Buffer.from(protege.split(":")[1]!, "base64"),
});

test("les documents sont dans la sauvegarde chiffrée et reviennent avec la restauration", () => {
  const racine = mkdtempSync(join(tmpdir(), "appli-patients-"));
  const ouverts: Coeur[] = [];
  const ouvrir = (poste: string) => {
    const coeur = ouvrirCoeur({
      dossierDonnees: join(racine, poste),
      horloge: () => new Date("2026-12-14T09:00:00Z"),
      coffre: coffreDuPoste(poste),
    });
    ouverts.push(coeur);
    return coeur;
  };
  try {
    const cle = join(racine, "cle-usb");
    mkdirSync(cle);
    const source = ouvrir("cabinet");
    source.creerCode("1234");
    const { id: patientId } = source.creerPatient({ nom: "Durand", prenom: "Camille" });
    const { id } = source.joindreDocument(patientId, fichier("ordonnance.pdf", pdf));
    source.configurerSauvegarde(cle, motDePasse);
    const sauvegarde = join(cle, readdirSync(cle)[0]!);
    // Le fichier de sauvegarde est chiffré : le contenu du document n'y est pas lisible.
    expect(readFileSync(sauvegarde).toString("latin1")).not.toContain(marqueur);

    ouvrir("nouveau-pc").restaurerSauvegarde(sauvegarde, motDePasse);
    const restaure = ouvrir("nouveau-pc");
    restaure.deverrouiller("1234");

    expect(restaure.listerDocuments(patientId).map((d) => d.nom)).toEqual(["ordonnance.pdf"]);
    expect(readFileSync(restaure.extraireDocument(id))).toEqual(pdf);
  } finally {
    while (ouverts.length) ouverts.pop()!.fermer();
    rmSync(racine, { recursive: true, force: true });
  }
});
