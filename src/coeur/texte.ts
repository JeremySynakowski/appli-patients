/** Forme de comparaison d'un texte : sans accents ni majuscules. */
export function simplifier(texte: string): string {
  return texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}
