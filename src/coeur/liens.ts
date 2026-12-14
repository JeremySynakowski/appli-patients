import type { DatabaseSync } from "node:sqlite";
import type { LienPatient, Patient, Relation } from "./types";

type Nature = "parent" | "recommande" | "conjoint" | "fratrie";

const relations: readonly Relation[] = ["parent", "enfant", "conjoint", "fratrie", "recommande_par", "a_recommande"];

/** Ce qu'une relation devient une fois écrite « source <nature> cible », vue depuis la fiche `patientId`. */
function enregistrement(patientId: number, autreId: number, relation: Relation) {
  switch (relation) {
    case "parent": // l'autre est un parent de ce patient
      return { source: autreId, cible: patientId, nature: "parent" as Nature };
    case "enfant":
      return { source: patientId, cible: autreId, nature: "parent" as Nature };
    case "recommande_par":
      return { source: autreId, cible: patientId, nature: "recommande" as Nature };
    case "a_recommande":
      return { source: patientId, cible: autreId, nature: "recommande" as Nature };
    default: {
      // Sans sens : une seule écriture par paire, la plus petite fiche d'abord.
      const [source, cible] = patientId < autreId ? [patientId, autreId] : [autreId, patientId];
      return { source, cible, nature: relation as Nature };
    }
  }
}

/** Ce que l'autre fiche est pour celle que l'on regarde. */
function relationVue(nature: Nature, estSource: boolean): Relation {
  if (nature === "parent") return estSource ? "enfant" : "parent";
  if (nature === "recommande") return estSource ? "a_recommande" : "recommande_par";
  return nature;
}

export function gestionLiens(base: DatabaseSync, dependances: { lirePatient(id: number): Patient }) {
  return {
    /** Les fiches des parents liés à ce patient : celles à qui l'on peut adresser sa facture. */
    parentsDe(patientId: number): number[] {
      return base
        .prepare("SELECT source_id AS id FROM lien WHERE cible_id = ? AND nature = 'parent' ORDER BY id")
        .all(patientId)
        .map((l) => Number(l.id));
    },

    /**
     * Relie deux fiches, depuis la première : `relation` dit ce qu'est l'autre fiche pour elle. Le lien
     * est visible, et cliquable, sur les deux fiches.
     */
    lierPatients(patientId: number, autreId: number, relation: Relation): void {
      if (!relations.includes(relation)) throw new Error("Choisissez la nature du lien.");
      dependances.lirePatient(patientId);
      dependances.lirePatient(autreId);
      if (patientId === autreId) throw new Error("Une fiche ne peut pas être reliée à elle-même.");
      const { source, cible, nature } = enregistrement(patientId, autreId, relation);
      const existe = (s: number, c: number) =>
        base.prepare("SELECT 1 FROM lien WHERE source_id = ? AND cible_id = ? AND nature = ?").get(s, c, nature);
      if (existe(source, cible)) throw new Error("Ces deux fiches sont déjà reliées ainsi.");
      // « Parent » et « recommandé » ont un sens : l'inverse serait contradictoire.
      if ((nature === "parent" || nature === "recommande") && existe(cible, source)) {
        throw new Error("Le lien inverse existe déjà entre ces deux fiches : il serait contradictoire.");
      }
      base.prepare("INSERT INTO lien (source_id, cible_id, nature) VALUES (?, ?, ?)").run(source, cible, nature);
    },

    /** Les liens de cette fiche, vus depuis elle : « parent », « enfant », « recommandé par »… */
    listerLiens(patientId: number): LienPatient[] {
      dependances.lirePatient(patientId);
      const lignes = base
        .prepare(
          `SELECT l.id, l.nature, l.source_id AS sourceId, l.cible_id AS cibleId FROM lien l
           WHERE l.source_id = ? OR l.cible_id = ?`,
        )
        .all(patientId, patientId);
      const ordre = new Map(relations.map((r, i) => [r, i]));
      return lignes
        .map((l) => {
          const estSource = Number(l.sourceId) === patientId;
          const autre = dependances.lirePatient(Number(estSource ? l.cibleId : l.sourceId));
          return {
            id: Number(l.id),
            autreId: autre.id,
            autreNom: `${autre.prenom} ${autre.nom}`,
            autreArchive: autre.archive,
            relation: relationVue(String(l.nature) as Nature, estSource),
          };
        })
        .sort((a, b) => ordre.get(a.relation)! - ordre.get(b.relation)! || a.id - b.id);
    },

    /** Supprime le lien, sur les deux fiches. Les fiches, elles, ne changent pas. */
    supprimerLien(id: number): void {
      const { changes } = base.prepare("DELETE FROM lien WHERE id = ?").run(id);
      if (changes === 0) throw new Error("Lien introuvable.");
    },
  };
}
