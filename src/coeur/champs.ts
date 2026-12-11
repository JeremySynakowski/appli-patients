import type { DatabaseSync } from "node:sqlite";
import { estUneDate } from "./dates";
import type { Champ, NatureChamp, SaisieChamp, TypeSeance, ValeursChamps } from "./types";

const natures: readonly NatureChamp[] = ["texte", "texte_long", "case", "liste", "nombre", "date"];

/** Ce qui porte des valeurs : la fiche d'un patient, ou une séance. */
type Porteur = "patient" | "seance";

const selection = "SELECT id, type_id AS typeId, libelle, nature, choix, masque FROM champ";

const depuisLigne = (ligne: Record<string, unknown>) =>
  ({ ...ligne, choix: JSON.parse(String(ligne.choix)), masque: ligne.masque === 1 }) as unknown as Champ;

function normaliser(libelle: string, nature: NatureChamp, choix: string[] = []) {
  if (!natures.includes(nature)) throw new Error("Nature de champ inconnue.");
  if (!libelle.trim()) throw new Error("Renseignez le libellé.");
  const retenus = nature === "liste" ? [...new Set(choix.map((c) => c.trim()).filter(Boolean))] : [];
  if (nature === "liste" && retenus.length === 0) throw new Error("Ajoutez au moins un choix.");
  return { libelle: libelle.trim(), choix: JSON.stringify(retenus) };
}

/** La valeur telle qu'elle sera gardée, ou une erreur si elle ne convient pas au champ. */
function verifierValeur({ libelle, nature, choix }: Champ, valeur: string): string {
  const refuser = (raison: string) => {
    throw new Error(`« ${libelle} » : ${raison}`);
  };
  if (nature === "nombre") {
    const nombre = valeur.replace(",", ".");
    if (!/^-?\d+(\.\d+)?$/.test(nombre)) refuser("saisissez un nombre.");
    return nombre;
  }
  if (nature === "date" && !estUneDate(valeur)) refuser("la date n'est pas valide.");
  if (nature === "liste" && !choix.includes(valeur)) refuser("choisissez une valeur de la liste.");
  if (nature === "case" && valeur !== "oui") refuser("la case est cochée ou non.");
  return valeur;
}

export function gestionChamps(base: DatabaseSync, dependances: { lireType(id: number): TypeSeance }) {
  function lire(id: number): Champ {
    const ligne = base.prepare(`${selection} WHERE id = ?`).get(id);
    if (!ligne) throw new Error("Champ introuvable.");
    return depuisLigne(ligne);
  }

  /** Tous les champs, masqués compris : ceux de la fiche patient puis ceux de chaque type, dans l'ordre choisi. */
  function lister(): Champ[] {
    return base.prepare(`${selection} ORDER BY type_id, position, id`).all().map(depuisLigne);
  }

  function lireValeurs(porteur: Porteur, id: number): ValeursChamps {
    const lignes = base.prepare(`SELECT champ_id, valeur FROM valeur_${porteur} WHERE ${porteur}_id = ?`).all(id);
    return Object.fromEntries(lignes.map((l) => [Number(l.champ_id), String(l.valeur)]));
  }

  /**
   * Écrit une fiche ou une séance et ses champs, ensemble ou pas du tout. Seuls les champs
   * cités dans la saisie changent : les autres, masqués compris, gardent leur valeur.
   */
  function enregistrer(
    porteur: Porteur,
    typeId: number | null,
    saisie: ValeursChamps,
    actuelles: ValeursChamps,
    ecrire: () => number,
  ): number {
    const changements = Object.entries(saisie).flatMap(([cle, brute]) => {
      const id = Number(cle);
      const valeur = brute.trim();
      // Une valeur inchangée passe toujours : elle a pu cesser d'être proposée depuis sa saisie.
      if (valeur === (actuelles[id] ?? "")) return [];
      const champ = lire(id);
      const applicable = porteur === "patient" ? champ.typeId === null : champ.typeId !== null && champ.typeId === typeId;
      if (!applicable) throw new Error("Ce champ ne s'applique pas ici.");
      return [{ id, valeur: valeur && verifierValeur(champ, valeur) }];
    });

    base.exec("BEGIN IMMEDIATE");
    try {
      const porteurId = ecrire();
      for (const { id, valeur } of changements) {
        base.prepare(`DELETE FROM valeur_${porteur} WHERE ${porteur}_id = ? AND champ_id = ?`).run(porteurId, id);
        if (valeur) {
          base
            .prepare(`INSERT INTO valeur_${porteur} (${porteur}_id, champ_id, valeur) VALUES (?, ?, ?)`)
            .run(porteurId, id, valeur);
        }
      }
      base.exec("COMMIT");
      return porteurId;
    } catch (erreur) {
      if (base.isTransaction) base.exec("ROLLBACK");
      throw erreur;
    }
  }

  function masquer(id: number, masque: boolean): void {
    lire(id);
    base.prepare("UPDATE champ SET masque = ? WHERE id = ?").run(Number(masque), id);
  }

  return {
    lister,
    lireValeurs,
    enregistrer,

    /** Réservées au titulaire. Un champ ne se supprime pas, il se masque : des fiches l'ont rempli. */
    administration: {
      creerChamp(saisie: SaisieChamp): Champ {
        const { libelle, choix } = normaliser(saisie.libelle, saisie.nature, saisie.choix);
        if (saisie.typeId !== null) dependances.lireType(saisie.typeId);
        const { lastInsertRowid } = base
          .prepare(
            `INSERT INTO champ (type_id, libelle, nature, choix, position)
             SELECT ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1 FROM champ`,
          )
          .run(saisie.typeId, libelle, saisie.nature, choix);
        return lire(Number(lastInsertRowid));
      },

      /** La nature d'un champ ne change pas : les valeurs déjà saisies n'auraient plus de sens. */
      modifierChamp(id: number, saisie: { libelle: string; choix?: string[] }): void {
        const champ = lire(id);
        const { libelle, choix } = normaliser(saisie.libelle, champ.nature, saisie.choix ?? champ.choix);
        base.prepare("UPDATE champ SET libelle = ?, choix = ? WHERE id = ?").run(libelle, choix, id);
      },

      /** D'un cran vers le début (-1) ou la fin (1) de la même fiche : il échange sa place avec son voisin. */
      deplacerChamp(id: number, sens: -1 | 1): void {
        const { typeId } = lire(id);
        const voisins = lister().filter((c) => c.typeId === typeId);
        const voisin = voisins[voisins.findIndex((c) => c.id === id) + sens];
        if (!voisin) return;
        const position = (champ: number) => Number(base.prepare("SELECT position FROM champ WHERE id = ?").get(champ)!.position);
        const [mienne, sienne] = [position(id), position(voisin.id)];
        const placer = base.prepare("UPDATE champ SET position = ? WHERE id = ?");
        base.exec("BEGIN IMMEDIATE");
        try {
          placer.run(sienne, id);
          placer.run(mienne, voisin.id);
          base.exec("COMMIT");
        } catch (erreur) {
          if (base.isTransaction) base.exec("ROLLBACK");
          throw erreur;
        }
      },

      masquerChamp: (id: number): void => masquer(id, true),
      afficherChamp: (id: number): void => masquer(id, false),
    },
  };
}

export type Champs = ReturnType<typeof gestionChamps>;
