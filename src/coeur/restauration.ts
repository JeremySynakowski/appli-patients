import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gestionReglages } from "./reglages";
import { cleDeSauvegarde, dechiffrerSauvegarde, type Coffre } from "./sauvegarde";

/** La date d'une sauvegarde, lue dans son nom, à défaut sur le fichier. */
function dateDe(chemin: string): string {
  const nom = basename(chemin).match(/(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z/);
  return nom ? `${nom[1]}T${nom[2]}:${nom[3]}:${nom[4]}.${nom[5]}Z` : statSync(chemin).mtime.toISOString();
}

interface Contexte {
  base: DatabaseSync;
  dossierDonnees: string;
  horloge: () => Date;
  coffre: Coffre;
  versionDuSchema: number;
}

/**
 * Remplace les données par celles d'une sauvegarde. Tout est vérifié avant de
 * toucher à quoi que ce soit. La base est ensuite fermée : le cœur doit être rouvert.
 */
export function restaurer(
  { base, dossierDonnees, horloge, coffre, versionDuSchema }: Contexte,
  chemin: string,
  motDePasse: string,
): void {
  let fichier: Buffer;
  try {
    fichier = readFileSync(chemin);
  } catch {
    throw new Error("Le fichier de sauvegarde est introuvable ou illisible.");
  }
  const contenu = dechiffrerSauvegarde(fichier, motDePasse);

  const temporaire = join(dossierDonnees, "restauration.tmp");
  try {
    writeFileSync(temporaire, contenu, { flush: true });
    preparer(temporaire, versionDuSchema, dateDe(chemin), coffre, cleDeSauvegarde(fichier, motDePasse));

    const copies = join(dossierDonnees, "copies");
    mkdirSync(copies, { recursive: true });
    const copie = join(copies, `avant-restauration-${horloge().toISOString().replace(/[:.]/g, "-")}.db`);
    rmSync(copie, { force: true });
    base.prepare("VACUUM INTO ?").run(copie);

    base.close();
    renameSync(temporaire, join(dossierDonnees, "cabinet.db"));
  } finally {
    rmSync(temporaire, { force: true });
  }
}

/** Contrôle la base restaurée et l'adapte à ce poste, avant de la mettre en place. */
function preparer(
  chemin: string,
  versionDuSchema: number,
  dateSauvegarde: string,
  coffre: Coffre,
  { sel, cle }: { sel: Buffer; cle: Buffer },
): void {
  const restauree = new DatabaseSync(chemin);
  try {
    if (Number(restauree.prepare("PRAGMA user_version").get()?.user_version) > versionDuSchema) {
      throw new Error(
        "Cette sauvegarde a été faite par une version plus récente de l'application. Installez la dernière version.",
      );
    }
    if (restauree.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok") {
      throw new Error("Les données de cette sauvegarde sont abîmées.");
    }
    const reglages = gestionReglages(restauree);
    reglages.ecrire("restauration_a_verifier", dateSauvegarde);
    reglages.ecrire("sauvegarde_derniere", dateSauvegarde);
    reglages.ecrire("sauvegarde_echec", "");
    try {
      // La clé était protégée par l'ancien poste : la protéger pour celui-ci.
      reglages.ecrire("sauvegarde_cle", coffre.proteger(cle));
      reglages.ecrire("sauvegarde_sel", sel.toString("hex"));
    } catch {
      // Sans protection disponible, la sauvegarde est à configurer à nouveau.
      reglages.ecrire("sauvegarde_dossier", "");
    }
  } finally {
    restauree.close();
  }
}
