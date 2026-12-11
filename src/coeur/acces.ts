import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Reglages } from "./reglages";
import type { EtatAcces } from "./types";

// Sans 0, O, 1, I ni L : le code de secours est recopié à la main.
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Empreinte salée par une fonction lente, sous la forme « sel:empreinte ». */
function empreinte(secret: string, sel = randomBytes(16)): string {
  const calculee = scryptSync(secret, sel, 32, { N: 2 ** 15, maxmem: 64 * 1024 * 1024 });
  return `${sel.toString("hex")}:${calculee.toString("hex")}`;
}

function correspond(secret: string, enregistree: string | undefined): boolean {
  if (!enregistree) return false;
  const sel = Buffer.from(enregistree.split(":")[0]!, "hex");
  return timingSafeEqual(Buffer.from(empreinte(secret, sel)), Buffer.from(enregistree));
}

const simplifierSecours = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

function nouveauCodeSecours(): string {
  const groupe = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join("");
  return [groupe(), groupe(), groupe(), groupe()].join("-");
}

function verifierFormat(code: string): void {
  if (!/^\d{4}$/.test(code)) throw new Error("Le code doit comporter 4 chiffres.");
}

export function gestionAcces(base: DatabaseSync, reglages: Reglages) {
  let ouvert = false;

  /** Enregistre un code et un nouveau code de secours, ensemble ou pas du tout. */
  function installer(code: string): { codeSecours: string } {
    const codeSecours = nouveauCodeSecours();
    base.exec("BEGIN IMMEDIATE");
    try {
      reglages.ecrire("code_empreinte", empreinte(code));
      reglages.ecrire("secours_empreinte", empreinte(simplifierSecours(codeSecours)));
      base.exec("COMMIT");
    } catch (erreur) {
      if (base.isTransaction) base.exec("ROLLBACK");
      throw erreur;
    }
    ouvert = true;
    return { codeSecours };
  }

  function exigerOuvert(): void {
    if (!ouvert) throw new Error("Application verrouillée.");
  }

  return {
    exigerOuvert,

    operations: {
      etatAcces(): EtatAcces {
        if (ouvert) return "ouvert";
        return reglages.lire("code_empreinte") ? "verrouille" : "a_creer";
      },

      /** Premier lancement. Le code de secours renvoyé ne pourra plus être relu. */
      creerCode(code: string): { codeSecours: string } {
        if (reglages.lire("code_empreinte")) throw new Error("Un code existe déjà.");
        verifierFormat(code);
        return installer(code);
      },

      deverrouiller(code: string): void {
        if (!correspond(code, reglages.lire("code_empreinte"))) throw new Error("Code incorrect.");
        ouvert = true;
      },

      /** Code oublié : le code de secours est consommé et un nouveau est donné. */
      reinitialiserCode(codeSecours: string, nouveauCode: string): { codeSecours: string } {
        if (!correspond(simplifierSecours(codeSecours), reglages.lire("secours_empreinte"))) {
          throw new Error("Code de secours incorrect.");
        }
        verifierFormat(nouveauCode);
        return installer(nouveauCode);
      },

      changerCode(codeActuel: string, nouveauCode: string): void {
        exigerOuvert();
        if (!correspond(codeActuel, reglages.lire("code_empreinte"))) {
          throw new Error("Code actuel incorrect.");
        }
        verifierFormat(nouveauCode);
        reglages.ecrire("code_empreinte", empreinte(nouveauCode));
      },
    },
  };
}

/** Rend chaque opération indisponible tant que l'application est verrouillée. */
export function proteger<T extends Record<string, (...args: never[]) => unknown>>(
  operations: T,
  exigerOuvert: () => void,
): T {
  return Object.fromEntries(
    Object.entries(operations).map(([nom, operation]) => [
      nom,
      (...args: never[]) => {
        exigerOuvert();
        return operation(...args);
      },
    ]),
  ) as T;
}
