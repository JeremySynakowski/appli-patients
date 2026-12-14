import type { DatabaseSync } from "node:sqlite";
import { jour, moisRevolus } from "./dates";
import { tranches } from "./statistiques";
import type { Compta, Compte, Facture, RepartitionPatients, TableauDeBord } from "./types";

interface Dependances {
  compteConnecte(): Compte;
  compta(du: string, au: string): Compta;
  facturesEnAttente(): Facture[];
}

const nombreAffiche = 5;

export function gestionTableauDeBord(base: DatabaseSync, horloge: () => Date, dependances: Dependances) {
  return {
    /**
     * Les patients par tranche d'âge et par sexe. Le titulaire voit toute la patientèle ; un remplaçant ne voit
     * que les patients qu'il a lui-même suivis. L'âge est celui d'aujourd'hui ; une fiche sans date de naissance
     * est comptée à part, une fiche sans sexe en « indéterminé ».
     */
    repartitionPatients(): RepartitionPatients {
      const compte = dependances.compteConnecte();
      const praticien = compte.role === "admin" ? null : compte.id;
      const aujourdhui = jour(horloge());
      const lignes = base
        .prepare(
          `SELECT p.date_naissance AS naissance, p.sexe AS sexe FROM patient p
           WHERE p.archive = 0 AND (? IS NULL OR p.id IN (SELECT patient_id FROM seance WHERE praticien_id = ?))`,
        )
        .all(praticien, praticien) as unknown as Array<{ naissance: string; sexe: string }>;

      const colonnes = [...tranches.map((t) => t.libelle as string), "Non renseigné"];
      const parTranche = colonnes.map((tranche) => ({ tranche, femmes: 0, hommes: 0, indetermine: 0 }));
      const total = { femmes: 0, hommes: 0, indetermine: 0 };
      for (const { naissance, sexe } of lignes) {
        const rang = naissance
          ? tranches.findIndex((t) => Math.floor(moisRevolus(naissance, aujourdhui) / 12) < t.avant)
          : colonnes.length - 1;
        const cle = sexe === "F" ? "femmes" : sexe === "M" ? "hommes" : "indetermine";
        parTranche[rang]![cle] += 1;
        total[cle] += 1;
      }
      return {
        // Une fiche sans date de naissance n'a pas de colonne tant qu'il n'y en a pas.
        tranches: parTranche.filter((t) => t.tranche !== "Non renseigné" || t.femmes + t.hommes + t.indetermine > 0) as RepartitionPatients["tranches"],
        ...total,
      };
    },

    /**
     * Les chiffres de l'accueil, au jour de l'horloge. Le titulaire voit tout le cabinet ; un remplaçant
     * ne voit que les patients et les séances qu'il a faits, et ni encaissement ni factures.
     */
    tableauDeBord(): TableauDeBord {
      const compte = dependances.compteConnecte();
      const titulaire = compte.role === "admin";
      const praticien = titulaire ? null : compte.id;
      const aujourdhui = jour(horloge());
      const annee = Number(aujourdhui.slice(0, 4));
      const mois = Number(aujourdhui.slice(5, 7));
      const debut = `${aujourdhui.slice(0, 7)}-01`;
      const precedent = mois === 1 ? `${annee - 1}-12` : `${annee}-${String(mois - 1).padStart(2, "0")}`;

      const seancesDans = (du: string, au: string) =>
        Number(
          base
            .prepare("SELECT COUNT(*) AS n FROM seance WHERE date BETWEEN ? AND ? AND (? IS NULL OR praticien_id = ?)")
            .get(du, au, praticien, praticien)!.n,
        );

      const derniersPatients = base
        .prepare(
          `SELECT p.id, p.nom, p.prenom, MAX(s.date) AS derniereSeance
           FROM seance s JOIN patient p ON p.id = s.patient_id
           WHERE p.archive = 0 AND (? IS NULL OR s.praticien_id = ?)
           GROUP BY p.id ORDER BY derniereSeance DESC, MAX(s.id) DESC LIMIT ?`,
        )
        .all(praticien, praticien, nombreAffiche) as unknown as TableauDeBord["derniersPatients"];

      const enAttente = titulaire
        ? dependances.facturesEnAttente().sort((a, b) => a.dateEmission.localeCompare(b.dateEmission) || a.id - b.id)
        : null;

      return {
        seancesDuMois: seancesDans(debut, aujourdhui.slice(0, 7) + "-31"),
        seancesMoisPrecedent: seancesDans(`${precedent}-01`, `${precedent}-31`),
        encaisseDuMoisCentimes: titulaire ? dependances.compta(debut, aujourdhui).encaisse.totalCentimes : null,
        facturesEnAttente: enAttente?.length ?? null,
        impayes:
          enAttente?.slice(0, nombreAffiche).map((f) => ({
            id: f.id,
            numero: f.numero,
            patient: f.patient,
            dateEmission: f.dateEmission,
            montantCentimes: f.montantCentimes,
          })) ?? null,
        derniersPatients,
      };
    },
  };
}
