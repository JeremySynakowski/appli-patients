import type { DatabaseSync } from "node:sqlite";
import type { AlerteBilan, Appareil, LigneBilan, SaisieBilan } from "./types";

const selection = "SELECT id, nom, masque FROM appareil";

const depuisLigne = (ligne: Record<string, unknown>): Appareil => ({
  id: Number(ligne.id),
  nom: String(ligne.nom),
  masque: ligne.masque === 1,
});

export function gestionBilan(base: DatabaseSync) {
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

  function masquer(id: number, masque: boolean): void {
    lireAppareil(id);
    base.prepare("UPDATE appareil SET masque = ? WHERE id = ?").run(Number(masque), id);
  }

  return {
    listerAppareils: lister,

    /** Ce qui a été noté pour une séance, dans l'ordre de la liste des appareils. */
    lire(seanceId: number): LigneBilan[] {
      return base
        .prepare(
          `SELECT b.appareil_id AS appareilId, b.coche, b.note, b.alerte FROM bilan b
           JOIN appareil a ON a.id = b.appareil_id WHERE b.seance_id = ? ORDER BY a.position, a.id`,
        )
        .all(seanceId)
        .map((l) => ({
          appareilId: Number(l.appareilId),
          coche: l.coche === 1,
          note: String(l.note),
          alerte: l.alerte === 1,
        }));
    },

    /**
     * Note le bilan d'une séance, dans la transaction de l'appelant. Un appareil sans case, sans note et
     * sans alerte n'est pas gardé. Un appareil masqué ne se renseigne plus, mais se conserve tel quel.
     */
    ecrire(seanceId: number, saisie: SaisieBilan = {}): void {
      for (const [cle, ligne] of Object.entries(saisie)) {
        const appareil = lireAppareil(Number(cle));
        const note = (ligne.note ?? "").trim();
        const coche = Number(ligne.coche ?? false);
        const alerte = Number(ligne.alerte ?? false);
        const existe = base.prepare("SELECT 1 FROM bilan WHERE seance_id = ? AND appareil_id = ?").get(seanceId, appareil.id);
        if (appareil.masque && !existe) throw new Error(`« ${appareil.nom} » n'est plus proposé.`);
        base.prepare("DELETE FROM bilan WHERE seance_id = ? AND appareil_id = ?").run(seanceId, appareil.id);
        if (coche || note || alerte) {
          base
            .prepare("INSERT INTO bilan (seance_id, appareil_id, coche, note, alerte) VALUES (?, ?, ?, ?, ?)")
            .run(seanceId, appareil.id, coche, note, alerte);
        }
      }
    },

    /** Les points en alerte sur un patient, de la séance la plus récente à la plus ancienne. */
    alertesPatient(patientId: number): AlerteBilan[] {
      return base
        .prepare(
          `SELECT s.id AS seanceId, s.date, a.id AS appareilId, a.nom AS appareil, b.note
           FROM bilan b JOIN seance s ON s.id = b.seance_id JOIN appareil a ON a.id = b.appareil_id
           WHERE s.patient_id = ? AND b.alerte = 1 ORDER BY s.date DESC, s.id DESC, a.position`,
        )
        .all(patientId) as unknown as AlerteBilan[];
    },

    /** Lève l'alerte : elle quitte la fiche du patient, la note de la séance reste. */
    leverAlerte(seanceId: number, appareilId: number): void {
      const { changes } = base
        .prepare("UPDATE bilan SET alerte = 0 WHERE seance_id = ? AND appareil_id = ? AND alerte = 1")
        .run(seanceId, appareilId);
      if (changes === 0) throw new Error("Cette alerte n'existe pas ou est déjà levée.");
    },

    /** Réservées au titulaire. */
    administration: {
      creerAppareil(nom: string): Appareil {
        const { lastInsertRowid } = base
          .prepare("INSERT INTO appareil (nom, position) SELECT ?, COALESCE(MAX(position), 0) + 1 FROM appareil")
          .run(verifierNom(nom));
        return lireAppareil(Number(lastInsertRowid));
      },

      renommerAppareil(id: number, nom: string): void {
        lireAppareil(id);
        base.prepare("UPDATE appareil SET nom = ? WHERE id = ?").run(verifierNom(nom), id);
      },

      /** D'un cran vers le début (-1) ou la fin (1) de la liste. */
      deplacerAppareil(id: number, sens: -1 | 1): void {
        lireAppareil(id);
        const ordre = lister().map((a) => a.id);
        const depart = ordre.indexOf(id);
        const arrivee = depart + sens;
        if (arrivee < 0 || arrivee >= ordre.length) return;
        [ordre[depart], ordre[arrivee]] = [ordre[arrivee]!, ordre[depart]!];
        const placer = base.prepare("UPDATE appareil SET position = ? WHERE id = ?");
        base.exec("BEGIN IMMEDIATE");
        try {
          ordre.forEach((appareil, rang) => placer.run(rang + 1, appareil));
          base.exec("COMMIT");
        } catch (erreur) {
          if (base.isTransaction) base.exec("ROLLBACK");
          throw erreur;
        }
      },

      masquerAppareil: (id: number): void => masquer(id, true),
      afficherAppareil: (id: number): void => masquer(id, false),
    },
  };
}

export type Bilan = ReturnType<typeof gestionBilan>;
