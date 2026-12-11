import { randomInt } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { correspond, empreinte, verifierFormat } from "./codes";
import { ID_ADMIN, type Comptes } from "./comptes";
import type { Reglages } from "./reglages";
import type { Compte, EtatAcces } from "./types";

// Sans 0, O, 1, I ni L : le code de secours est recopié à la main.
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const simplifierSecours = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

function nouveauCodeSecours(): string {
  const groupe = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join("");
  return [groupe(), groupe(), groupe(), groupe()].join("-");
}

export function gestionAcces(base: DatabaseSync, reglages: Reglages, comptes: Comptes) {
  /** L'identifiant du compte connecté. */
  let connecte: number | null = null;
  let aServi = false;

  function ouvrir(id: number): void {
    connecte = id;
    aServi = true;
  }

  function codeCree(): boolean {
    return comptes.lister().length > 0;
  }

  /** Enregistre le code de l'admin et un nouveau code de secours, ensemble ou pas du tout. */
  function installer(enregistrerCode: () => void): { codeSecours: string } {
    const codeSecours = nouveauCodeSecours();
    base.exec("BEGIN IMMEDIATE");
    try {
      enregistrerCode();
      reglages.ecrire("secours_empreinte", empreinte(simplifierSecours(codeSecours)));
      base.exec("COMMIT");
    } catch (erreur) {
      if (base.isTransaction) base.exec("ROLLBACK");
      throw erreur;
    }
    ouvrir(ID_ADMIN);
    return { codeSecours };
  }

  function compte(): Compte {
    if (connecte === null) throw new Error("Application verrouillée.");
    return comptes.lire(connecte);
  }

  function exigerOuvert(): void {
    compte();
  }

  return {
    compte,
    exigerOuvert,

    exigerAdmin(): void {
      if (compte().role !== "admin") throw new Error("Réservé au titulaire du cabinet.");
    },

    /** Vrai dès que quelqu'un s'est connecté, même déconnecté depuis. */
    aServi: () => aServi,

    operations: {
      etatAcces(): EtatAcces {
        if (connecte !== null) return "ouvert";
        return codeCree() ? "verrouille" : "a_creer";
      },

      /** Les comptes qui peuvent se connecter, pour l'écran de déverrouillage. */
      comptesDeConnexion(): Compte[] {
        return comptes.lister().filter((c) => c.actif);
      },

      compteConnecte(): Compte | null {
        return connecte === null ? null : compte();
      },

      /** Premier lancement. Le code de secours renvoyé ne pourra plus être relu. */
      creerCode(code: string): { codeSecours: string } {
        if (codeCree()) throw new Error("Un code existe déjà.");
        verifierFormat(code);
        return installer(() => comptes.creerAdmin(code));
      },

      deverrouiller(code: string, compteId: number = ID_ADMIN): void {
        if (!correspond(code, comptes.empreinteDe(compteId))) throw new Error("Code incorrect.");
        ouvrir(compteId);
      },

      deconnecter(): void {
        connecte = null;
      },

      /** Code de l'admin oublié : le code de secours est consommé et un nouveau est donné. */
      reinitialiserCode(codeSecours: string, nouveauCode: string): { codeSecours: string } {
        if (!correspond(simplifierSecours(codeSecours), reglages.lire("secours_empreinte"))) {
          throw new Error("Code de secours incorrect.");
        }
        verifierFormat(nouveauCode);
        return installer(() => comptes.enregistrerCode(ID_ADMIN, nouveauCode));
      },

      /** Chacun change son propre code. */
      changerCode(codeActuel: string, nouveauCode: string): void {
        const { id } = compte();
        if (!correspond(codeActuel, comptes.empreinteDe(id))) {
          throw new Error("Code actuel incorrect.");
        }
        verifierFormat(nouveauCode);
        comptes.enregistrerCode(id, nouveauCode);
      },
    },
  };
}

/** Rend chaque opération indisponible tant que la condition n'est pas remplie. */
export function proteger<T extends Record<string, (...args: never[]) => unknown>>(
  operations: T,
  exiger: () => void,
): T {
  return Object.fromEntries(
    Object.entries(operations).map(([nom, operation]) => [
      nom,
      (...args: never[]) => {
        exiger();
        return operation(...args);
      },
    ]),
  ) as T;
}
