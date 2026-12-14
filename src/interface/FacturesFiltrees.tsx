import { useState } from "react";
import type { EtatRecherche } from "../coeur/rechercheFactures";
import type { Aller } from "./App";
import { Badge, EtatVide } from "./Composants";
import { formaterJour, formaterMontant, useDonnee } from "./outils";

const etats: Array<[EtatRecherche, string]> = [
  ["toutes", "Toutes"],
  ["attente", "En attente de règlement"],
  ["reglees", "Réglées"],
  ["annulees", "Annulées et avoirs"],
];

/**
 * La liste des factures, filtrable (état, praticien, numéro ou destinataire) et paginée par le cœur :
 * chaque facture n'y figure qu'une fois. `du` et `au` bornent la date d'émission.
 */
export function FacturesFiltrees({
  aller,
  du,
  au,
  etatImpose,
}: {
  aller: Aller;
  du?: string;
  au?: string;
  /** Un état fixé par l'écran : le filtre « État » n'est alors pas proposé. */
  etatImpose?: EtatRecherche;
}) {
  const [choisi, setEtat] = useState<EtatRecherche>("toutes");
  const etat = etatImpose ?? choisi;
  const [praticienId, setPraticienId] = useState<number | null>(null);
  const [texte, setTexte] = useState("");
  const [page, setPage] = useState(1);
  const { donnee: comptes = [] } = useDonnee(() => window.coeur.listerComptes(), []);
  const { donnee: resultat, erreur } = useDonnee(
    () => window.coeur.rechercherFactures({ du, au, etat, praticienId, texte, page }),
    [du, au, etat, praticienId, texte, page],
  );
  /** Un critère qui change ramène à la première page. */
  const filtrer = <T,>(regler: (valeur: T) => void) => (valeur: T) => {
    regler(valeur);
    setPage(1);
  };

  return (
    <>
      <div className="actions periodes">
        {etatImpose === undefined && (
        <label>
          État
          <select value={etat} onChange={(e) => filtrer(setEtat)(e.target.value as EtatRecherche)}>
            {etats.map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {libelle}
              </option>
            ))}
          </select>
        </label>
        )}
        {comptes.length > 1 && (
          <label>
            Praticien
            <select
              value={praticienId ?? ""}
              onChange={(e) => filtrer(setPraticienId)(e.target.value === "" ? null : Number(e.target.value))}
            >
              <option value="">Tous</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Numéro ou destinataire
          <input type="search" value={texte} onChange={(e) => filtrer(setTexte)(e.target.value)} />
        </label>
      </div>
      {erreur && <p role="alert">{erreur}</p>}
      {resultat && resultat.total === 0 && (
        <EtatVide>
          {etat === "toutes" && !texte && praticienId === null
            ? "Aucune facture. Pour en créer une, ouvrez une fiche patient et choisissez « Facturer » sur une séance."
            : "Aucune facture ne correspond à ces critères."}
        </EtatVide>
      )}
      {resultat && resultat.total > 0 && (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">Numéro</th>
                <th scope="col">Date</th>
                <th scope="col">Destinataire</th>
                <th scope="col">Praticien</th>
                <th scope="col">État</th>
                <th scope="col" className="nombre">
                  Montant
                </th>
              </tr>
            </thead>
            <tbody>
              {resultat.factures.map((f) => (
                <tr key={f.id} onClick={() => aller({ nom: "facture", id: f.id })}>
                  <td>
                    <button className="lien">{f.numero}</button>
                  </td>
                  <td>{formaterJour(f.dateEmission)}</td>
                  <td>{f.destinataire.nom}</td>
                  <td>{comptes.find((c) => c.id === f.praticienId)?.nom ?? ""}</td>
                  <td>
                    {f.annule ? (
                      <Badge etat="annulee">Avoir de {f.annule.numero}</Badge>
                    ) : f.annuleePar ? (
                      <Badge etat="annulee">Annulée</Badge>
                    ) : f.reglement ? (
                      <Badge etat="reglee">Réglée</Badge>
                    ) : (
                      <Badge etat="attente">En attente</Badge>
                    )}
                  </td>
                  <td className="nombre">{formaterMontant(f.montantCentimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="actions pagination">
            <span className="discrete">
              {resultat.total} facture{resultat.total > 1 ? "s" : ""}
            </span>
            {resultat.pages > 1 && (
              <>
                <button className="secondaire" disabled={resultat.page <= 1} onClick={() => setPage(resultat.page - 1)}>
                  Précédente
                </button>
                <span>
                  Page {resultat.page} sur {resultat.pages}
                </span>
                <button
                  className="secondaire"
                  disabled={resultat.page >= resultat.pages}
                  onClick={() => setPage(resultat.page + 1)}
                >
                  Suivante
                </button>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
