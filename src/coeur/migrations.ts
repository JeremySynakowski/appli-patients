/**
 * Migrations du schéma, dans l'ordre. La version d'une base est le nombre de
 * migrations qu'elle a reçues. Une migration publiée ne se modifie plus : on en
 * ajoute une à la suite.
 */
export const migrations: readonly string[] = [
  "CREATE TABLE reglage (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)",
];
