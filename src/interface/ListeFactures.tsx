import { useState } from "react";
import type { Aller } from "./App";
import { Badge, EtatVide } from "./Composants";
import { formaterJour, formaterMontant, useDonnee } from "./outils";

export function ListeFactures({ aller }: { aller: Aller }) {
  const [enAttente, setEnAttente] = useState(false);
  const { donnee: factures, erreur } = useDonnee(
    () => (enAttente ? window.coeur.facturesEnAttente() : window.coeur.listerFactures()),
    [enAttente],
  );

  return (
    <>
      <h1>Factures</h1>
      <label className="case">
        <input type="checkbox" checked={enAttente} onChange={(e) => setEnAttente(e.target.checked)} />
        Seulement les factures en attente de règlement
      </label>
      {erreur && <p role="alert">{erreur}</p>}
      {enAttente && factures?.length === 0 && <EtatVide>Aucune facture en attente de règlement.</EtatVide>}
      {!enAttente && factures?.length === 0 && (
        <EtatVide>
          Aucune facture. Pour en créer une, ouvrez une fiche patient et choisissez « Facturer » sur une séance.
        </EtatVide>
      )}
      {factures && factures.length > 0 && (
        <table>
          <thead>
            <tr>
              <th scope="col">Numéro</th>
              <th scope="col">Date</th>
              <th scope="col">Destinataire</th>
              <th scope="col">État</th>
              <th scope="col" className="nombre">
                Montant
              </th>
            </tr>
          </thead>
          <tbody>
            {factures.map((f) => (
              <tr key={f.id} onClick={() => aller({ nom: "facture", id: f.id })}>
                <td>
                  <button className="lien">{f.numero}</button>
                </td>
                <td>{formaterJour(f.dateEmission)}</td>
                <td>{f.destinataire.nom}</td>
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
      )}
    </>
  );
}
