import type { PontCoeur, PontSysteme } from "../main/pont";

declare global {
  interface Window {
    coeur: PontCoeur;
    systeme: PontSysteme;
  }
}
