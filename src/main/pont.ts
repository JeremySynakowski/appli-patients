import type { Accueil } from "../coeur/types";

/** Ce que l'interface peut demander au cœur métier, via `window.coeur`. */
export interface PontCoeur {
  accueil(): Promise<Accueil>;
}
