const iso = (date: Date) => date.toLocaleDateString("sv-SE");

/** Les raccourcis de période, calculés depuis le jour de ce poste. */
export const raccourcis = [
  ["Aujourd'hui", (a: number, m: number, j: number) => [new Date(a, m, j), new Date(a, m, j)]],
  ["Hier", (a: number, m: number, j: number) => [new Date(a, m, j - 1), new Date(a, m, j - 1)]],
  ["Ce mois-ci", (a: number, m: number, j: number) => [new Date(a, m, 1), new Date(a, m, j)]],
  // Le jour 0 d'un mois est le dernier du mois précédent.
  ["Le mois dernier", (a: number, m: number) => [new Date(a, m - 1, 1), new Date(a, m, 0)]],
  ["Cette année", (a: number, m: number, j: number) => [new Date(a, 0, 1), new Date(a, m, j)]],
  ["L'année dernière", (a: number) => [new Date(a - 1, 0, 1), new Date(a - 1, 11, 31)]],
] as const;

export type Raccourci = (typeof raccourcis)[number][0];

/** Les statistiques s'ouvrent sur les 12 derniers mois, du 1er du mois d'il y a 11 mois à aujourd'hui. */
export const douzeMois = "12 derniers mois";

export function periodeDe(raccourci: Raccourci | typeof douzeMois): { du: string; au: string } {
  const jour = new Date();
  if (raccourci === douzeMois) {
    return { du: iso(new Date(jour.getFullYear(), jour.getMonth() - 11, 1)), au: iso(jour) };
  }
  const [, calculer] = raccourcis.find(([nom]) => nom === raccourci)!;
  const [du, au] = calculer(jour.getFullYear(), jour.getMonth(), jour.getDate());
  return { du: iso(du!), au: iso(au!) };
}
