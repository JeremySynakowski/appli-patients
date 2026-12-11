import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Ouvre la base et l'amène à la dernière version du schéma. */
export function ouvrirBase(
  dossierDonnees: string,
  migrations: readonly string[],
  horloge: () => Date,
): DatabaseSync {
  mkdirSync(dossierDonnees, { recursive: true });
  const base = new DatabaseSync(join(dossierDonnees, "cabinet.db"));
  try {
    migrer(base, dossierDonnees, migrations, horloge);
  } catch (erreur) {
    base.close();
    throw erreur;
  }
  return base;
}

function migrer(
  base: DatabaseSync,
  dossierDonnees: string,
  migrations: readonly string[],
  horloge: () => Date,
): void {
  const version = Number(base.prepare("PRAGMA user_version").get()?.user_version);

  if (version > migrations.length) {
    throw new Error(
      "Ces données ont été créées par une version plus récente de l'application. Installez la dernière version.",
    );
  }
  if (version === migrations.length) return;
  if (version > 0) copierAvantMigration(base, dossierDonnees, version, horloge);

  // Tout ou rien : en cas d'échec, la base reste à sa version de départ.
  base.exec("BEGIN IMMEDIATE");
  try {
    for (const migration of migrations.slice(version)) base.exec(migration);
    base.exec(`PRAGMA user_version = ${migrations.length}`);
    base.exec("COMMIT");
  } catch (erreur) {
    // SQLite annule parfois de lui-même (disque plein) : ne pas masquer l'erreur d'origine.
    if (base.isTransaction) base.exec("ROLLBACK");
    throw erreur;
  }
}

function copierAvantMigration(
  base: DatabaseSync,
  dossierDonnees: string,
  version: number,
  horloge: () => Date,
): void {
  const dossierCopies = join(dossierDonnees, "copies");
  mkdirSync(dossierCopies, { recursive: true });
  const date = horloge().toISOString().replace(/[:.]/g, "-");
  const copie = join(dossierCopies, `cabinet-v${version}-${date}.db`);
  // Une copie du même instant ne peut venir que d'une migration échouée, base inchangée.
  rmSync(copie, { force: true });
  base.prepare("VACUUM INTO ?").run(copie);
}
