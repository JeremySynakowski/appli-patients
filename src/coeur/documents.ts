import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Compte, DocumentPatient, Patient, Seance } from "./types";

/** Au-delà, un fichier alourdit chaque sauvegarde : mieux vaut le réduire avant de le joindre. */
export const tailleMaximale = 10 * 1024 * 1024;
const refusType = "Ce fichier n'est pas un PDF ou une image (PDF, PNG, JPEG, GIF ou WebP).";
const caracteresInterdits = /[\\/:*?"<>|\u0000-\u001f]/;

/** Ce que le fichier est vraiment, d'après ses premiers octets, avec les extensions qui lui conviennent. */
function extensionsDe(contenu: Buffer): string[] | null {
  const debut = (octets: number[]) => octets.every((o, i) => contenu[i] === o);
  if (debut([0x25, 0x50, 0x44, 0x46, 0x2d])) return [".pdf"];
  if (debut([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return [".png"];
  if (debut([0xff, 0xd8, 0xff])) return [".jpg", ".jpeg"];
  if (debut([0x47, 0x49, 0x46, 0x38]) && [0x37, 0x39].includes(contenu[4] ?? 0) && contenu[5] === 0x61) return [".gif"];
  if (debut([0x52, 0x49, 0x46, 0x46]) && contenu.subarray(8, 12).toString("latin1") === "WEBP") return [".webp"];
  return null;
}

function verifierNom(nom: string): string {
  const propre = nom.trim();
  if (!/[^.\s]/.test(propre)) throw new Error("Renseignez le nom du document.");
  if (caracteresInterdits.test(propre)) throw new Error('Le nom ne peut contenir ni / \\ : * ? " < > |.');
  return propre;
}

interface Dependances {
  lirePatient(id: number): Patient;
  lireSeance(id: number): Seance;
  lireCompte(id: number): Compte;
  compteConnecte(): Compte;
}

const selection = `SELECT id, patient_id AS patientId, seance_id AS seanceId, nom, taille, ajoute_le AS ajouteLe,
  praticien_id AS praticienId FROM document`;

export function gestionDocuments(
  base: DatabaseSync,
  horloge: () => Date,
  dossierDonnees: string,
  dependances: Dependances,
) {
  /** Les copies que l'on ouvre dans un lecteur : dans le dossier de données, effacées à chaque fermeture. */
  const dossierOuverts = join(dossierDonnees, "ouverts");

  function nettoyer(): void {
    try {
      rmSync(dossierOuverts, { recursive: true, force: true });
    } catch {
      // Un lecteur qui tient encore un fichier : il sera effacé à la prochaine ouverture.
    }
  }
  nettoyer();

  const completer = (ligne: Record<string, unknown>): DocumentPatient =>
    ({ ...ligne, praticienNom: dependances.lireCompte(Number(ligne.praticienId)).nom }) as unknown as DocumentPatient;

  function lire(id: number): DocumentPatient {
    const ligne = base.prepare(`${selection} WHERE id = ?`).get(id);
    if (!ligne) throw new Error("Document introuvable.");
    return completer(ligne);
  }

  /** Comme pour une séance : son auteur et le titulaire seulement. */
  function exigerDroitSur(id: number): DocumentPatient {
    const document = lire(id);
    const compte = dependances.compteConnecte();
    if (compte.role !== "admin" && compte.id !== document.praticienId) {
      throw new Error("Seuls son auteur et le titulaire peuvent renommer ou retirer ce document.");
    }
    return document;
  }

  return {
    nettoyer,

    /** Du plus récent au plus ancien. Le contenu ne sort que par `extraireDocument`. */
    listerDocuments(patientId: number): DocumentPatient[] {
      dependances.lirePatient(patientId);
      return base
        .prepare(`${selection} WHERE patient_id = ? ORDER BY ajoute_le DESC, id DESC`)
        .all(patientId)
        .map(completer);
    },

    /** Lit le fichier choisi, vérifie qu'il s'agit d'un PDF ou d'une image de taille permise, et le joint. */
    joindreDocument(patientId: number, chemin: string, seanceId: number | null = null): DocumentPatient {
      dependances.lirePatient(patientId);
      if (seanceId !== null && dependances.lireSeance(seanceId).patientId !== patientId) {
        throw new Error("Cette séance n'est pas celle de ce patient.");
      }
      let taille: number;
      try {
        const infos = statSync(chemin);
        if (!infos.isFile()) throw new Error();
        taille = infos.size;
      } catch {
        throw new Error("Le fichier est introuvable.");
      }
      if (taille > tailleMaximale) {
        throw new Error(`Ce fichier dépasse ${tailleMaximale / 1024 / 1024} Mo : réduisez-le avant de le joindre.`);
      }
      const contenu = readFileSync(chemin);
      const nom = verifierNom(basename(chemin));
      if (!extensionsDe(contenu)?.includes(extname(nom).toLowerCase())) throw new Error(refusType);

      const { lastInsertRowid } = base
        .prepare(
          `INSERT INTO document (patient_id, seance_id, praticien_id, nom, taille, ajoute_le, contenu)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(patientId, seanceId, dependances.compteConnecte().id, nom, contenu.length, horloge().toISOString(), contenu);
      return lire(Number(lastInsertRowid));
    },

    /** L'extension d'origine est conservée : le document reste du même type. */
    renommerDocument(id: number, nom: string): void {
      const { nom: actuel } = exigerDroitSur(id);
      const extension = extname(actuel);
      let propre = verifierNom(nom);
      // Le seul nom de l'extension (« .pdf ») ne nomme rien.
      if (propre.toLowerCase() === extension.toLowerCase()) throw new Error("Renseignez le nom du document.");
      if (extname(propre).toLowerCase() !== extension.toLowerCase()) propre += extension;
      base.prepare("UPDATE document SET nom = ? WHERE id = ?").run(propre, id);
    },

    /** Définitif : le contenu est effacé du fichier, pas seulement oublié. */
    retirerDocument(id: number): void {
      exigerDroitSur(id);
      base.exec("PRAGMA secure_delete = ON");
      base.prepare("DELETE FROM document WHERE id = ?").run(id);
    },

    /** Une copie du fichier, à ouvrir dans un lecteur ; rend son chemin. Réservé au processus principal. */
    extraireDocument(id: number): string {
      const { nom } = lire(id);
      const ligne = base.prepare("SELECT contenu FROM document WHERE id = ?").get(id)!;
      mkdirSync(dossierOuverts, { recursive: true });
      const chemin = join(dossierOuverts, `${id}-${nom}`);
      writeFileSync(chemin, ligne.contenu as Uint8Array);
      return chemin;
    },
  };
}
