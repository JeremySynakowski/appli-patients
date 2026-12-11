import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Reglages } from "./reglages";
import type { EtatSauvegarde } from "./types";

/** Protection d'un secret par le système (sous Windows : liée à la session de l'utilisateur). */
export interface Coffre {
  proteger(secret: Buffer): string;
  reveler(protege: string): Buffer;
}

// Format d'un fichier : marque | sel (16) | vecteur (12) | sceau (16) | base chiffrée.
const marque = Buffer.from("APPLI-PATIENTS-SAUVEGARDE-1\n");
const nomDeSauvegarde = /^sauvegarde-appli-patients-[0-9TZ-]+\.sauvegarde$/;
const aConserver = 30;
const septJours = 7 * 24 * 3600 * 1000;

function deriverCle(motDePasse: string, sel: Buffer): Buffer {
  return scryptSync(motDePasse.normalize("NFC"), sel, 32, { N: 2 ** 15, maxmem: 64 * 1024 * 1024 });
}

function chiffrer(contenu: Buffer, cle: Buffer, sel: Buffer): Buffer {
  const vecteur = randomBytes(12);
  const chiffreur = createCipheriv("aes-256-gcm", cle, vecteur);
  chiffreur.setAAD(Buffer.concat([marque, sel]));
  const chiffre = Buffer.concat([chiffreur.update(contenu), chiffreur.final()]);
  return Buffer.concat([marque, sel, vecteur, chiffreur.getAuthTag(), chiffre]);
}

/** La clé d'un fichier de sauvegarde, d'après son sel et le mot de passe. */
export function cleDeSauvegarde(fichier: Buffer, motDePasse: string): { sel: Buffer; cle: Buffer } {
  const sel = fichier.subarray(marque.length, marque.length + 16);
  return { sel, cle: deriverCle(motDePasse, sel) };
}

/** Rend la base contenue dans une sauvegarde, après avoir vérifié qu'elle est intacte. */
export function dechiffrerSauvegarde(fichier: Buffer, motDePasse: string): Buffer {
  const refus = new Error("Mot de passe incorrect ou fichier abîmé.");
  const debut = marque.length;
  if (fichier.length < debut + 44 || !fichier.subarray(0, debut).equals(marque)) throw refus;
  const sel = fichier.subarray(debut, debut + 16);
  const vecteur = fichier.subarray(debut + 16, debut + 28);
  const sceau = fichier.subarray(debut + 28, debut + 44);
  try {
    const dechiffreur = createDecipheriv("aes-256-gcm", deriverCle(motDePasse, sel), vecteur, {
      authTagLength: 16,
    });
    dechiffreur.setAAD(Buffer.concat([marque, sel]));
    dechiffreur.setAuthTag(sceau);
    return Buffer.concat([dechiffreur.update(fichier.subarray(debut + 44)), dechiffreur.final()]);
  } catch {
    throw refus;
  }
}

function verifierDossier(dossier: string): void {
  if (!existsSync(dossier) || !statSync(dossier).isDirectory()) {
    throw new Error("Le dossier de sauvegarde est introuvable. Branchez la clé USB ou le disque externe.");
  }
}

export function gestionSauvegarde(
  base: DatabaseSync,
  reglages: Reglages,
  dossierDonnees: string,
  horloge: () => Date,
  coffre: Coffre,
) {
  /** Une image cohérente de la base, prise pendant que l'application l'utilise. */
  function instantane(): Buffer {
    const temporaire = join(dossierDonnees, "instantane.tmp");
    rmSync(temporaire, { force: true });
    try {
      base.prepare("VACUUM INTO ?").run(temporaire);
      return readFileSync(temporaire);
    } finally {
      rmSync(temporaire, { force: true });
    }
  }

  function cleEnregistree(): Buffer {
    try {
      return coffre.reveler(reglages.lire("sauvegarde_cle")!);
    } catch {
      throw new Error("La clé de sauvegarde est illisible sur ce poste. Configurez à nouveau la sauvegarde.");
    }
  }

  function ecrire(): void {
    const dossier = reglages.lire("sauvegarde_dossier");
    if (!dossier) throw new Error("La sauvegarde n'est pas configurée.");
    verifierDossier(dossier);
    const sel = Buffer.from(reglages.lire("sauvegarde_sel")!, "hex");
    const contenu = chiffrer(instantane(), cleEnregistree(), sel);

    const instant = horloge().toISOString();
    const destination = join(dossier, `sauvegarde-appli-patients-${instant.replace(/[:.]/g, "-")}.sauvegarde`);
    // Écrire à côté puis renommer : une clé retirée en cours de route ne laisse pas de fausse sauvegarde.
    const partiel = `${destination}.partiel`;
    try {
      writeFileSync(partiel, contenu, { flush: true });
      renameSync(partiel, destination);
    } finally {
      rmSync(partiel, { force: true });
    }
    reglages.ecrire("sauvegarde_derniere", instant);
    purger(dossier);
  }

  /** Le ménage ne doit jamais faire passer pour ratée une sauvegarde déjà écrite. */
  function purger(dossier: string): void {
    try {
      const anciennes = readdirSync(dossier).filter((f) => nomDeSauvegarde.test(f)).sort().reverse().slice(aConserver);
      for (const ancienne of anciennes) {
        try {
          rmSync(join(dossier, ancienne), { force: true });
        } catch {
          // Fichier bloqué : les autres sont tout de même effacés.
        }
      }
    } catch {
      // Dossier illisible : nouvel essai à la prochaine sauvegarde.
    }
  }

  /** Sauvegarde, et retient l'échec pour pouvoir le montrer plus tard. */
  function sauvegarder(): void {
    try {
      ecrire();
      reglages.ecrire("sauvegarde_echec", "");
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      reglages.ecrire("sauvegarde_echec", message);
      throw erreur;
    }
  }

  return {
    sauvegarder,

    etatSauvegarde(): EtatSauvegarde {
      const derniere = reglages.lire("sauvegarde_derniere") ?? null;
      const reference = new Date(derniere ?? reglages.lire("mise_en_service")!);
      return {
        configuree: Boolean(reglages.lire("sauvegarde_dossier")),
        dossier: reglages.lire("sauvegarde_dossier") ?? "",
        derniere,
        echec: reglages.lire("sauvegarde_echec") ?? "",
        alerte: horloge().getTime() - reference.getTime() > septJours,
      };
    },

    /** Choisit le support et le mot de passe, puis fait une première sauvegarde. */
    configurerSauvegarde(dossier: string, motDePasse: string): void {
      if (motDePasse.length < 8) {
        throw new Error("Le mot de passe de sauvegarde doit comporter au moins 8 caractères.");
      }
      verifierDossier(dossier);
      const sel = randomBytes(16);
      const protegee = coffre.proteger(deriverCle(motDePasse, sel));
      reglages.ecrire("sauvegarde_dossier", dossier);
      reglages.ecrire("sauvegarde_sel", sel.toString("hex"));
      reglages.ecrire("sauvegarde_cle", protegee);
      sauvegarder();
    },
  };
}
