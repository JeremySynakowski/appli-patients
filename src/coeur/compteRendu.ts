import { estUneDate } from "./dates";
import { remplirModele } from "./modeles";
import type { Champ, CompteRendu, Patient, Praticien, Seance, TypeSeance, ValeursChamps } from "./types";

interface Dependances {
  lireType(id: number): TypeSeance;
  lirePatient(id: number): Patient;
  lireSeance(id: number): Seance;
  lirePraticien(): Praticien;
  listerChamps(): Champ[];
}

/** Ouvertes à tous ceux qui sont connectés : un remplaçant rédige aussi des comptes rendus. */
export function gestionCompteRendu(dependances: Dependances) {
  return {
    /**
     * Le modèle du type, rempli pour ce patient et cette date ; `personnalises` : les champs de la
     * séance déjà saisis. Vide si le type n'a pas de modèle. Ne retient rien : c'est le point de départ
     * d'un texte que le praticien modifie.
     */
    preremplirCompteRendu(typeId: number, patientId: number, date: string, personnalises: ValeursChamps = {}): string {
      if (!estUneDate(date)) throw new Error("La date de la séance n'est pas valide.");
      const type = dependances.lireType(typeId);
      if (!type.modele) return "";
      const champs = dependances.listerChamps().filter((c) => c.typeId === typeId);
      return remplirModele(type.modele, dependances.lirePatient(patientId), date, champs, personnalises);
    },

    /** De quoi imprimer ou exporter le compte rendu d'une séance, avec l'en-tête du cabinet. */
    compteRendu(seanceId: number): CompteRendu {
      const seance = dependances.lireSeance(seanceId);
      const patient = dependances.lirePatient(seance.patientId);
      const { tarifCentimes: _, ...cabinet } = dependances.lirePraticien();
      return {
        cabinet,
        patient: `${patient.prenom} ${patient.nom}`,
        date: seance.date,
        typeNom: seance.typeNom,
        motif: seance.motif,
        texte: seance.compteRendu,
        praticienNom: seance.praticienNom,
      };
    },
  };
}
