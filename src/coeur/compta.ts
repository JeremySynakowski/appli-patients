import { writeFileSync } from "node:fs";
import { estUneDate } from "./dates";
import type { Compta, Compte, Facture, LigneCompta, ModeReglement } from "./types";
import { classeur, type Cellule } from "./xlsx";

const libellesModes: Record<ModeReglement, string> = {
  especes: "Espèces",
  cheque: "Chèque",
  carte: "Carte",
  virement: "Virement",
};

interface Dependances {
  listerFactures(): Facture[];
  listerComptes(): Compte[];
}

const somme = (lignes: LigneCompta[]) => lignes.reduce((total, l) => total + l.montantCentimes, 0);

export function gestionCompta({ listerFactures, listerComptes }: Dependances) {
  /** Les comptes d'une période, et les règlements qui composent l'encaissé. */
  function calculer(du: string, au: string): { compta: Compta; reglees: LigneCompta[] } {
    if (!estUneDate(du) || !estUneDate(au) || du > au) throw new Error("La période n'est pas valide.");
    const dans = (date: string) => date >= du && date <= au;
    const comptes = listerComptes();
    const ligne = (f: Facture): LigneCompta => ({
      id: f.id,
      numero: f.numero,
      date: f.dateEmission,
      patient: f.patient,
      montantCentimes: f.montantCentimes,
      praticienId: f.praticienId,
      praticienNom: comptes.find((c) => c.id === f.praticienId)!.nom,
      reglement: f.reglement,
    });

    // De la plus ancienne à la plus récente, comme un livre de comptes.
    const toutes = listerFactures().reverse();
    // Une facture annulée et son annulation ne comptent dans aucun total.
    const enVigueur = toutes.filter((f) => !f.annule && !f.annuleePar).map(ligne);
    const factures = enVigueur.filter((l) => dans(l.date));
    const reglees = enVigueur
      .filter((l) => l.reglement && dans(l.reglement.date))
      .sort((a, b) => a.reglement!.date.localeCompare(b.reglement!.date));
    const enAttente = factures.filter((l) => !l.reglement);

    const annulations = toutes
      .filter((a) => a.annule)
      .map((a) => {
        const facture = toutes.find((f) => f.id === a.annule!.id)!;
        return { id: a.id, numero: a.numero, date: a.dateEmission, facture: ligne(facture) };
      })
      .filter((a) => dans(a.date) || dans(a.facture.date));

    const parMode: Record<ModeReglement, number> = { especes: 0, cheque: 0, carte: 0, virement: 0 };
    for (const l of reglees) parMode[l.reglement!.mode] += l.montantCentimes;

    const parPraticien = comptes
      .map((compte) => {
        const siennes = factures.filter((l) => l.praticienId === compte.id);
        return {
          praticienId: compte.id,
          nom: compte.nom,
          nombreFactures: siennes.length,
          factureCentimes: somme(siennes),
          encaisseCentimes: somme(reglees.filter((l) => l.praticienId === compte.id)),
          actif: compte.actif,
        };
      })
      // Un ancien remplaçant n'apparaît que sur les périodes où il a compté.
      .filter((p) => p.actif || p.nombreFactures > 0 || p.encaisseCentimes > 0)
      .map(({ actif: _, ...p }) => p);

    return {
      compta: {
        totalFactureCentimes: somme(factures),
        factures,
        encaisse: { totalCentimes: somme(reglees), parMode },
        enAttente,
        totalEnAttenteCentimes: somme(enAttente),
        annulations,
        parPraticien,
      },
      reglees,
    };
  }

  return {
    /** Entre deux jours compris : facturé à la date d'émission, encaissé à la date du règlement. */
    compta: (du: string, au: string): Compta => calculer(du, au).compta,

    /** Écrit la période dans un classeur Excel, à l'emplacement choisi. */
    exporterCompta(du: string, au: string, chemin: string): void {
      if (!chemin.toLowerCase().endsWith(".xlsx")) throw new Error("Le fichier doit se terminer par .xlsx.");
      const { compta, reglees } = calculer(du, au);
      const jour = (date: string): Cellule => ({ date });
      const euros = (centimes: number): Cellule => ({ euros: centimes });
      const contenu = classeur([
        {
          nom: "Synthèse",
          lignes: [
            ["Du", jour(du)],
            ["Au", jour(au)],
            ["Total facturé", euros(compta.totalFactureCentimes)],
            ["Total encaissé", euros(compta.encaisse.totalCentimes)],
            ...Object.entries(libellesModes).map(([mode, libelle]) => [
              `Encaissé : ${libelle}`,
              euros(compta.encaisse.parMode[mode as ModeReglement]),
            ]),
            ["En attente de règlement", euros(compta.totalEnAttenteCentimes)],
            [],
            ["Praticien", "Factures", "Facturé", "Encaissé"],
            ...compta.parPraticien.map((p) => [
              p.nom,
              p.nombreFactures,
              euros(p.factureCentimes),
              euros(p.encaisseCentimes),
            ]),
          ],
        },
        {
          nom: "Factures",
          lignes: [
            ["Date", "Numéro", "Patient", "Praticien", "Montant", "Règlement", "Réglée le"],
            ...compta.factures.map((l) => [
              jour(l.date),
              l.numero,
              l.patient,
              l.praticienNom,
              euros(l.montantCentimes),
              l.reglement ? libellesModes[l.reglement.mode] : "En attente",
              l.reglement ? jour(l.reglement.date) : "",
            ]),
          ],
        },
        {
          nom: "Règlements",
          lignes: [
            ["Réglée le", "Mode", "Montant", "Numéro", "Date de facture", "Patient", "Praticien"],
            ...reglees.map((l) => [
              jour(l.reglement!.date),
              libellesModes[l.reglement!.mode],
              euros(l.montantCentimes),
              l.numero,
              jour(l.date),
              l.patient,
              l.praticienNom,
            ]),
          ],
        },
        {
          nom: "Annulations",
          lignes: [
            ["Facture annulée", "Date de facture", "Patient", "Montant", "Annulation", "Annulée le"],
            ...compta.annulations.map((a) => [
              a.facture.numero,
              jour(a.facture.date),
              a.facture.patient,
              euros(a.facture.montantCentimes),
              a.numero,
              jour(a.date),
            ]),
          ],
        },
      ]);
      try {
        writeFileSync(chemin, contenu);
      } catch {
        throw new Error("Le fichier n'a pas pu être écrit. Est-il ouvert dans Excel ?");
      }
    },
  };
}
