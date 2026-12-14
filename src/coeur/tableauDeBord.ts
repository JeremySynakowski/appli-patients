import type { DatabaseSync } from "node:sqlite";
import { jour } from "./dates";
import type { Compta, Compte, Facture, TableauDeBord } from "./types";

interface Dependances {
  compteConnecte(): Compte;
  compta(du: string, au: string): Compta;
  facturesEnAttente(): Facture[];
}

const nombreAffiche = 5;

export function gestionTableauDeBord(base: DatabaseSync, horloge: () => Date, dependances: Dependances) {
  return {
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

      // Les alertes des patients que ce praticien a suivis.
      const alertes = base
        .prepare(
          `SELECT p.id AS patientId, p.prenom || ' ' || p.nom AS patient, a.nom AS appareil, b.note, s.date
           FROM bilan b JOIN seance s ON s.id = b.seance_id JOIN appareil a ON a.id = b.appareil_id
           JOIN patient p ON p.id = s.patient_id
           WHERE b.alerte = 1 AND p.archive = 0
             AND (? IS NULL OR p.id IN (SELECT patient_id FROM seance WHERE praticien_id = ?))
           ORDER BY s.date DESC, s.id DESC, a.position`,
        )
        .all(praticien, praticien) as unknown as TableauDeBord["alertes"];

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
        nombreAlertes: alertes.length,
        alertes: alertes.slice(0, nombreAffiche),
      };
    },
  };
}
