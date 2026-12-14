import type { DatabaseSync } from "node:sqlite";
import type { AntecedentAppareil, Appareil, SaisieAntecedentsAppareils } from "./types";

const selection = "SELECT id, nom, masque FROM appareil";

const depuisLigne = (ligne: Record<string, unknown>): Appareil => ({
  id: Number(ligne.id),
  nom: String(ligne.nom),
  masque: ligne.masque === 1,
});

export function gestionAntecedentsAppareils(base: DatabaseSync) {
  function lireAppareil(id: number): Appareil {
    const ligne = base.prepare(`${selection} WHERE id = ?`).get(id);
    if (!ligne) throw new Error("Appareil introuvable.");
    return depuisLigne(ligne);
  }

  /** Tous les appareils, masqués compris, dans l'ordre choisi. */
  function lister(): Appareil[] {
    return base.prepare(`${selection} ORDER BY position, id`).all().map(depuisLigne);
  }

  function verifierNom(nom: string): string {
    const propre = nom.trim();
    if (!propre) throw new Error("Renseignez le nom.");
    return propre;
  }

  /** Les derniers changements du titulaire, de quoi annuler le dernier geste. Perdu à la fermeture du cœur. */
  const journal: Array<{ decrit: string; annuler: () => void }> = [];
  const noter = (decrit: string, annuler: () => void) => {
    journal.push({ decrit, annuler });
    if (journal.length > 30) journal.shift();
  };

  const fixerMasque = (id: number, masque: boolean) =>
    base.prepare("UPDATE appareil SET masque = ? WHERE id = ?").run(Number(masque), id);

  function masquer(id: number, masque: boolean): void {
    const appareil = lireAppareil(id);
    fixerMasque(id, masque);
    if (appareil.masque !== masque) {
      noter(`${masque ? "Masquage" : "Réaffichage"} de « ${appareil.nom} »`, () => fixerMasque(id, appareil.masque));
    }
  }

  function ordonner(ordre: number[]): void {
    const actuel = lister().map((a) => a.id);
    const voulu = [...ordre.filter((id) => actuel.includes(id)), ...actuel.filter((id) => !ordre.includes(id))];
    const placer = base.prepare("UPDATE appareil SET position = ? WHERE id = ?");
    base.exec("BEGIN IMMEDIATE");
    try {
      voulu.forEach((id, rang) => placer.run(rang + 1, id));
      base.exec("COMMIT");
    } catch (erreur) {
      if (base.isTransaction) base.exec("ROLLBACK");
      throw erreur;
    }
  }


  return {
    listerAppareils: lister,

    /**
     * Les appareils d'un patient : une case et un commentaire chacun. Les appareils masqués ne figurent que
     * s'ils ont été renseignés.
     */
    lireAntecedentsAppareils(patientId: number): AntecedentAppareil[] {
      const lignes = base
        .prepare("SELECT appareil_id AS id, coche, note FROM antecedent_appareil WHERE patient_id = ?")
        .all(patientId);
      return lister()
        .map((a): AntecedentAppareil => {
          const l = lignes.find((x) => Number(x.id) === a.id);
          return { appareilId: a.id, appareil: a.nom, masque: a.masque, coche: l?.coche === 1, note: l ? String(l.note) : "" };
        })
        .filter((l) => !l.masque || l.coche || l.note);
    },

    /**
     * Note les appareils d'un patient. Seuls les appareils cités changent. Un appareil sans case et sans
     * commentaire n'est pas gardé ; un commentaire seul coche l'appareil. Un appareil masqué ne se renseigne
     * plus, mais ce qui l'est déjà se conserve.
     */
    enregistrerAntecedentsAppareils(patientId: number, saisie: SaisieAntecedentsAppareils): void {
      if (!base.prepare("SELECT 1 FROM patient WHERE id = ?").get(patientId)) throw new Error("Patient introuvable.");
      const changements = Object.entries(saisie).map(([cle, ligne]) => {
        const appareil = lireAppareil(Number(cle));
        const note = (ligne.note ?? "").trim();
        const existe = base
          .prepare("SELECT 1 FROM antecedent_appareil WHERE patient_id = ? AND appareil_id = ?")
          .get(patientId, appareil.id);
        if (appareil.masque && !existe) throw new Error(`« ${appareil.nom} » n'est plus proposé.`);
        return { id: appareil.id, coche: Boolean(ligne.coche) || note !== "", note };
      });
      base.exec("BEGIN IMMEDIATE");
      try {
        for (const { id, coche, note } of changements) {
          base.prepare("DELETE FROM antecedent_appareil WHERE patient_id = ? AND appareil_id = ?").run(patientId, id);
          if (coche) {
            base
              .prepare("INSERT INTO antecedent_appareil (patient_id, appareil_id, coche, note) VALUES (?, ?, 1, ?)")
              .run(patientId, id, note);
          }
        }
        base.exec("COMMIT");
      } catch (erreur) {
        if (base.isTransaction) base.exec("ROLLBACK");
        throw erreur;
      }
    },

    /** Réservées au titulaire. */
    administration: {
      /** Sans `rang`, l'appareil passe en dernier ; sinon il prend cette place (à partir de 0). */
      creerAppareil(nom: string, rang?: number): Appareil {
        const propre = verifierNom(nom);
        const avant = lister().map((a) => a.id);
        const { lastInsertRowid } = base
          .prepare("INSERT INTO appareil (nom, position) SELECT ?, COALESCE(MAX(position), 0) + 1 FROM appareil")
          .run(propre);
        const id = Number(lastInsertRowid);
        if (rang !== undefined && Number.isInteger(rang) && rang >= 0 && rang < avant.length) {
          ordonner([...avant.slice(0, rang), id, ...avant.slice(rang)]);
        }
        // Un appareil ne se supprime pas : annuler son ajout le masque.
        noter(`Ajout de « ${propre} »`, () => fixerMasque(id, true));
        return lireAppareil(id);
      },

      renommerAppareil(id: number, nom: string): void {
        const appareil = lireAppareil(id);
        base.prepare("UPDATE appareil SET nom = ? WHERE id = ?").run(verifierNom(nom), id);
        noter(`Renommage de « ${appareil.nom} »`, () => {
          base.prepare("UPDATE appareil SET nom = ? WHERE id = ?").run(appareil.nom, id);
        });
      },

      /** D'un cran vers le début (-1) ou la fin (1) de la liste. */
      deplacerAppareil(id: number, sens: -1 | 1): void {
        const { nom } = lireAppareil(id);
        const avant = lister().map((a) => a.id);
        const arrivee = avant.indexOf(id) + sens;
        if (arrivee < 0 || arrivee >= avant.length) return;
        const ordre = [...avant];
        [ordre[arrivee - sens], ordre[arrivee]] = [ordre[arrivee]!, ordre[arrivee - sens]!];
        ordonner(ordre);
        noter(`Déplacement de « ${nom} »`, () => ordonner(avant));
      },

      /** Place l'appareil au rang donné (à partir de 0), par exemple après un glisser-déposer. */
      placerAppareil(id: number, rang: number): void {
        const { nom } = lireAppareil(id);
        const avant = lister().map((a) => a.id);
        if (!Number.isInteger(rang) || rang < 0 || rang >= avant.length) throw new Error("Place inconnue.");
        const ordre = avant.filter((autre) => autre !== id);
        ordre.splice(rang, 0, id);
        if (ordre.every((autre, i) => autre === avant[i])) return;
        ordonner(ordre);
        noter(`Déplacement de « ${nom} »`, () => ordonner(avant));
      },

      /** Sur combien de fiches chaque appareil est coché, pour décider de ceux que l'on masque. */
      compterUtilisationsAppareils(): Record<number, number> {
        const lignes = base.prepare("SELECT appareil_id AS id, COUNT(*) AS n FROM antecedent_appareil WHERE coche = 1 GROUP BY appareil_id").all();
        return Object.fromEntries(lister().map((a) => [a.id, Number(lignes.find((l) => Number(l.id) === a.id)?.n ?? 0)]));
      },

      /** Défait le dernier geste fait sur la liste des appareils. Renvoie ce qui a été défait, ou null. */
      annulerDernierChangementAppareil(): string | null {
        const dernier = journal.pop();
        if (!dernier) return null;
        dernier.annuler();
        return dernier.decrit;
      },

      masquerAppareil: (id: number): void => masquer(id, true),
      afficherAppareil: (id: number): void => masquer(id, false),
    },
  };
}

export type AntecedentsAppareils = ReturnType<typeof gestionAntecedentsAppareils>;
