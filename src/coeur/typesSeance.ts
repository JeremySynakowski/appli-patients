import type { DatabaseSync } from "node:sqlite";
import { verifierModele } from "./modeles";
import { verifierMontant } from "./praticien";
import type { SaisieTypeSeance, TypeSeance } from "./types";

const selection = "SELECT id, nom, tarif_centimes AS tarifCentimes, actif, modele FROM type_seance";

const depuisLigne = (ligne: Record<string, unknown>) =>
  ({ ...ligne, actif: ligne.actif === 1 }) as unknown as TypeSeance;

function normaliser(saisie: SaisieTypeSeance, modeleActuel = "") {
  const nom = saisie.nom.trim();
  if (!nom) throw new Error("Renseignez le nom.");
  if (saisie.tarifCentimes !== null) verifierMontant(saisie.tarifCentimes);
  const modele = saisie.modele === undefined ? modeleActuel : saisie.modele.trim();
  verifierModele(modele);
  return { nom, tarifCentimes: saisie.tarifCentimes, modele };
}

export function gestionTypesSeance(base: DatabaseSync) {
  function lire(id: number): TypeSeance {
    const ligne = base.prepare(`${selection} WHERE id = ?`).get(id);
    if (!ligne) throw new Error("Type de consultation introuvable.");
    return depuisLigne(ligne);
  }

  /** Tous les types, désactivés compris, dans l'ordre choisi. */
  function lister(): TypeSeance[] {
    return base.prepare(`${selection} ORDER BY position, id`).all().map(depuisLigne);
  }

  function activer(id: number, actif: boolean): void {
    lire(id);
    base.prepare("UPDATE type_seance SET actif = ? WHERE id = ?").run(Number(actif), id);
  }

  return {
    lire,
    lister,

    /** Réservées au titulaire. Un type ne se supprime pas : des séances le portent. */
    administration: {
      creerTypeSeance(saisie: SaisieTypeSeance): TypeSeance {
        const { nom, tarifCentimes, modele } = normaliser(saisie);
        const { lastInsertRowid } = base
          .prepare(
            `INSERT INTO type_seance (nom, tarif_centimes, modele, position)
             SELECT ?, ?, ?, COALESCE(MAX(position), 0) + 1 FROM type_seance`,
          )
          .run(nom, tarifCentimes, modele);
        return lire(Number(lastInsertRowid));
      },

      modifierTypeSeance(id: number, saisie: SaisieTypeSeance): void {
        const { nom, tarifCentimes, modele } = normaliser(saisie, lire(id).modele);
        base
          .prepare("UPDATE type_seance SET nom = ?, tarif_centimes = ?, modele = ? WHERE id = ?")
          .run(nom, tarifCentimes, modele, id);
      },

      /** D'un cran vers le début (-1) ou la fin (1) de la liste. */
      deplacerTypeSeance(id: number, sens: -1 | 1): void {
        lire(id);
        const ordre = lister().map((t) => t.id);
        const depart = ordre.indexOf(id);
        const arrivee = depart + sens;
        if (arrivee < 0 || arrivee >= ordre.length) return;
        [ordre[depart], ordre[arrivee]] = [ordre[arrivee]!, ordre[depart]!];
        const placer = base.prepare("UPDATE type_seance SET position = ? WHERE id = ?");
        base.exec("BEGIN IMMEDIATE");
        try {
          ordre.forEach((type, rang) => placer.run(rang + 1, type));
          base.exec("COMMIT");
        } catch (erreur) {
          if (base.isTransaction) base.exec("ROLLBACK");
          throw erreur;
        }
      },

      desactiverTypeSeance: (id: number): void => activer(id, false),
      reactiverTypeSeance: (id: number): void => activer(id, true),
    },
  };
}
