import type { PontCoeur } from "../main/pont";

declare global {
  interface Window {
    coeur: PontCoeur;
  }
}
