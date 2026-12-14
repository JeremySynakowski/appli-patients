import type { DatabaseSync } from "node:sqlite";
import type { AlerteBilan, Appareil, LigneBilan, PassageAppareil, SaisieBilan, SyntheseAppareil } from "./types";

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

  const etatDe = (l: Record<string, unknown>): "ras" | "a_noter" => (l.ras === 1 ? "ras" : "a_noter");

  return {
    listerAppareils: lister,

    /** Ce qui a été noté pour une séance, dans l'ordre de la liste des appareils. */
    lire(seanceId: number): LigneBilan[] {
      return base
        .prepare(
          `SELECT b.appareil_id AS appareilId, b.ras, b.coche, b.note, b.alerte FROM bilan b
           JOIN appareil a ON a.id = b.appareil_id WHERE b.seance_id = ? ORDER BY a.position, a.id`,
        )
        .all(seanceId)
        .map((l) => ({
          appareilId: Number(l.appareilId),
          ras: l.ras === 1,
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
        const ras = Boolean(ligne.ras);
        // « RAS » exclut le reste : un appareil sans particularité n'a ni case, ni note, ni alerte.
        const note = ras ? "" : (ligne.note ?? "").trim();
        const coche = Number(!ras && (ligne.coche ?? false));
        const alerte = Number(!ras && (ligne.alerte ?? false));
        const existe = base.prepare("SELECT 1 FROM bilan WHERE seance_id = ? AND appareil_id = ?").get(seanceId, appareil.id);
        if (appareil.masque && !existe) throw new Error(`« ${appareil.nom} » n'est plus proposé.`);
        base.prepare("DELETE FROM bilan WHERE seance_id = ? AND appareil_id = ?").run(seanceId, appareil.id);
        if (ras || coche || note || alerte) {
          base
            .prepare("INSERT INTO bilan (seance_id, appareil_id, ras, coche, note, alerte) VALUES (?, ?, ?, ?, ?, ?)")
            .run(seanceId, appareil.id, Number(ras), coche, note, alerte);
        }
      }
    },

    /**
     * Le dernier état connu de chaque appareil chez un patient : celui de la séance la plus récente qui l'a
     * noté. Un appareil jamais noté est « non examiné ». Les appareils masqués ne figurent que s'ils ont été notés.
     */
    synthesePatient(patientId: number): SyntheseAppareil[] {
      const dernieres = base
        .prepare(
          `SELECT b.appareil_id AS appareilId, b.ras, b.note, b.alerte, s.id AS seanceId, s.date
           FROM bilan b JOIN seance s ON s.id = b.seance_id
           WHERE s.patient_id = ? ORDER BY s.date DESC, s.id DESC`,
        )
        .all(patientId);
      return lister()
        .map((a): SyntheseAppareil => {
          const l = dernieres.find((d) => Number(d.appareilId) === a.id);
          return l
            ? {
                appareilId: a.id,
                appareil: a.nom,
                masque: a.masque,
                etat: etatDe(l),
                note: String(l.note),
                alerte: l.alerte === 1,
                seanceId: Number(l.seanceId),
                date: String(l.date),
              }
            : { appareilId: a.id, appareil: a.nom, masque: a.masque, etat: "non_examine", note: "", alerte: false, seanceId: null, date: null };
        })
        .filter((l) => !l.masque || l.seanceId !== null);
    },

    /** Ce qui a été noté pour un appareil chez un patient, de la séance la plus récente à la plus ancienne. */
    historiqueAppareil(patientId: number, appareilId: number): PassageAppareil[] {
      lireAppareil(appareilId);
      return base
        .prepare(
          `SELECT s.id AS seanceId, s.date, b.ras, b.note, b.alerte FROM bilan b JOIN seance s ON s.id = b.seance_id
           WHERE s.patient_id = ? AND b.appareil_id = ? ORDER BY s.date DESC, s.id DESC`,
        )
        .all(patientId, appareilId)
        .map((l) => ({
          seanceId: Number(l.seanceId),
          date: String(l.date),
          etat: etatDe(l),
          note: String(l.note),
          alerte: l.alerte === 1,
        }));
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

      /** Combien de séances ont noté chaque appareil, pour décider de ceux que l'on masque. */
      compterUtilisationsAppareils(): Record<number, number> {
        const lignes = base.prepare("SELECT appareil_id AS id, COUNT(*) AS n FROM bilan GROUP BY appareil_id").all();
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

export type Bilan = ReturnType<typeof gestionBilan>;
