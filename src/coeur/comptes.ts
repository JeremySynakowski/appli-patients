import type { DatabaseSync } from "node:sqlite";
import { empreinte, verifierFormat } from "./codes";
import type { Reglages } from "./reglages";
import type { Compte } from "./types";

/** Le titulaire. Tous les autres comptes sont des remplaçants. */
export const ID_ADMIN = 1;

export function gestionComptes(base: DatabaseSync, reglages: Reglages) {
  /** L'admin porte le nom saisi dans les informations professionnelles. */
  function nomAdmin(): string {
    return JSON.parse(reglages.lire("praticien") ?? "{}").nom || "Titulaire";
  }

  function depuisLigne(ligne: Record<string, unknown>): Compte {
    const id = Number(ligne.id);
    return {
      id,
      nom: id === ID_ADMIN ? nomAdmin() : String(ligne.nom),
      role: id === ID_ADMIN ? "admin" : "remplacant",
      actif: Boolean(ligne.actif),
    };
  }

  function lire(id: number): Compte {
    const ligne = base.prepare("SELECT id, nom, actif FROM utilisateur WHERE id = ?").get(id);
    if (!ligne) throw new Error("Compte introuvable.");
    return depuisLigne(ligne);
  }

  function lister(): Compte[] {
    return base.prepare("SELECT id, nom, actif FROM utilisateur ORDER BY id").all().map(depuisLigne);
  }

  function exigerRemplacant(id: number): void {
    if (lire(id).role === "admin") throw new Error("Le compte du titulaire ne se modifie pas ici.");
  }

  function verifierNom(nom: string): string {
    const propre = nom.trim();
    if (!propre) throw new Error("Renseignez le nom.");
    return propre;
  }

  function enregistrerCode(id: number, code: string): void {
    base.prepare("UPDATE utilisateur SET code_empreinte = ? WHERE id = ?").run(empreinte(code), id);
  }

  function activer(id: number, actif: boolean): void {
    exigerRemplacant(id);
    base.prepare("UPDATE utilisateur SET actif = ? WHERE id = ?").run(Number(actif), id);
  }

  return {
    lire,
    lister,
    enregistrerCode,

    /** L'empreinte du code d'un compte ; rien s'il est désactivé ou inconnu. */
    empreinteDe(id: number): string | undefined {
      const ligne = base.prepare("SELECT code_empreinte FROM utilisateur WHERE id = ? AND actif = 1").get(id);
      return ligne ? String(ligne.code_empreinte) : undefined;
    },

    creerAdmin(code: string): void {
      base
        .prepare("INSERT INTO utilisateur (id, nom, code_empreinte) VALUES (?, '', ?)")
        .run(ID_ADMIN, empreinte(code));
    },

    /** Réservées au titulaire. */
    administration: {
      listerComptes: lister,

      creerCompte(nom: string, code: string): Compte {
        const propre = verifierNom(nom);
        verifierFormat(code);
        const { lastInsertRowid } = base
          .prepare("INSERT INTO utilisateur (nom, code_empreinte) VALUES (?, ?)")
          .run(propre, empreinte(code));
        return lire(Number(lastInsertRowid));
      },

      renommerCompte(id: number, nom: string): void {
        exigerRemplacant(id);
        base.prepare("UPDATE utilisateur SET nom = ? WHERE id = ?").run(verifierNom(nom), id);
      },

      /** Pour un remplaçant qui a oublié le sien. */
      changerCodeCompte(id: number, code: string): void {
        exigerRemplacant(id);
        verifierFormat(code);
        enregistrerCode(id, code);
      },

      /** Le compte ne peut plus se connecter ; ses séances gardent son nom. */
      desactiverCompte: (id: number): void => activer(id, false),
      reactiverCompte: (id: number): void => activer(id, true),
    },
  };
}

export type Comptes = ReturnType<typeof gestionComptes>;
