/**
 * Migrations du schéma, dans l'ordre. La version d'une base est le nombre de
 * migrations qu'elle a reçues. Une migration publiée ne se modifie plus : on en
 * ajoute une à la suite.
 */
export const migrations: readonly string[] = [
  "CREATE TABLE reglage (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)",
  `CREATE TABLE patient (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    prenom TEXT NOT NULL,
    date_naissance TEXT NOT NULL,
    adresse TEXT NOT NULL,
    code_postal TEXT NOT NULL,
    ville TEXT NOT NULL,
    telephone TEXT NOT NULL,
    email TEXT NOT NULL,
    profession TEXT NOT NULL,
    antecedents TEXT NOT NULL,
    responsable_nom TEXT NOT NULL,
    responsable_prenom TEXT NOT NULL,
    responsable_telephone TEXT NOT NULL
  )`,
];
