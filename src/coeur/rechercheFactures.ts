import { estUneDate } from "./dates";
import type { Facture } from "./types";

export type EtatRecherche = "toutes" | "attente" | "reglees" | "annulees";

export interface CriteresFactures {
  /** AAAA-MM-JJ, sur la date d'émission ; l'un ou l'autre peut manquer. */
  du?: string;
  au?: string;
  etat?: EtatRecherche;
  praticienId?: number | null;
  /** Une partie du numéro, du destinataire ou du patient, sans tenir compte des accents ni des majuscules. */
  texte?: string;
  /** À partir de 1. */
  page?: number;
  parPage?: number;
}

export interface PageFactures {
  factures: Facture[];
  /** Le nombre de factures qui répondent aux critères, toutes pages confondues. */
  total: number;
  page: number;
  pages: number;
}

const simplifier = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Une facture « en attente » : en vigueur et pas encore réglée. Un avoir et une facture annulée n'y sont pas. */
const enAttente = (f: Facture) => !f.annule && !f.annuleePar && !f.reglement;

const etats: Record<EtatRecherche, (f: Facture) => boolean> = {
  toutes: () => true,
  attente: enAttente,
  reglees: (f) => !f.annule && !f.annuleePar && f.reglement !== null,
  annulees: (f) => f.annule !== null || f.annuleePar !== null,
};

export function gestionRechercheFactures({ listerFactures }: { listerFactures(): Facture[] }) {
  return {
    /**
     * Les factures qui répondent aux critères, de la plus récente à la plus ancienne, par pages : chacune
     * n'apparaît qu'une fois. Réservée au titulaire, comme toutes les factures.
     */
    rechercherFactures(criteres: CriteresFactures = {}): PageFactures {
      const { du, au, etat = "toutes", praticienId = null, texte = "", parPage = 20 } = criteres;
      for (const jour of [du, au]) {
        if (jour !== undefined && !estUneDate(jour)) throw new Error("La période n'est pas valide.");
      }
      if (du && au && du > au) throw new Error("La période n'est pas valide.");
      if (!(etat in etats)) throw new Error("État de facture inconnu.");
      if (!Number.isInteger(parPage) || parPage < 1 || parPage > 200) throw new Error("Taille de page invalide.");

      const cherche = simplifier(texte.trim());
      const retenues = listerFactures().filter(
        (f) =>
          etats[etat](f) &&
          (!du || f.dateEmission >= du) &&
          (!au || f.dateEmission <= au) &&
          (praticienId === null || f.praticienId === praticienId) &&
          (!cherche || simplifier(`${f.numero} ${f.destinataire.nom} ${f.patient}`).includes(cherche)),
      );

      const pages = Math.max(1, Math.ceil(retenues.length / parPage));
      const page = Math.min(Math.max(1, Math.trunc(criteres.page ?? 1)), pages);
      return { factures: retenues.slice((page - 1) * parPage, page * parPage), total: retenues.length, page, pages };
    },
  };
}
