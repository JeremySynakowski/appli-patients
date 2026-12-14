/** « 14 décembre 2026 », pour une date AAAA-MM-JJ lue en UTC. */
export const dateLongue = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });

/** Vrai pour une date réelle au format AAAA-MM-JJ. */
export function estUneDate(texte: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texte)) return false;
  const date = new Date(`${texte}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(texte);
}

/** Le jour local, au format AAAA-MM-JJ. */
export function jour(date: Date): string {
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

/** Les mois révolus entre deux jours AAAA-MM-JJ. */
export function moisRevolus(du: string, au: string): number {
  const [a1, m1, j1] = du.split("-").map(Number);
  const [a2, m2, j2] = au.split("-").map(Number);
  return (a2! - a1!) * 12 + (m2! - m1!) - (j2! < j1! ? 1 : 0);
}
