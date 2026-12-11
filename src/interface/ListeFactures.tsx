import { useState } from "react";
import type { Aller } from "./App";
import { Encaissements } from "./Encaissements";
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
      <Encaissements />
      <label className="case">
        <input type="checkbox" checked={enAttente} onChange={(e) => setEnAttente(e.target.checked)} />
        Seulement les factures en attente de règlement
      </label>
      {erreur && <p role="alert">{erreur}</p>}
      {enAttente && factures?.length === 0 && <p className="encadre">Aucune facture en attente de règlement.</p>}
      {!enAttente && factures?.length === 0 && (
        <p className="encadre">Aucune facture. Pour en créer une, ouvrez une fiche patient et choisissez « Facturer » sur une séance.</p>
      )}
      {factures && factures.length > 0 && (
        <table>
          <thead>
            <tr>
              <th scope="col">Numéro</th>
              <th scope="col">Date</th>
              <th scope="col">Destinataire</th>
              <th scope="col">Montant</th>
            </tr>
          </thead>
          <tbody>
            {factures.map((f) => (
              <tr key={f.id} onClick={() => aller({ nom: "facture", id: f.id })}>
                <td>
                  <button className="lien">{f.numero}</button>
                  {f.annule && <small> Avoir sur {f.annule.numero}</small>}
                  {f.annuleePar && <small> Annulée</small>}
                  {!f.annule && !f.annuleePar && <small> {f.reglement ? "Réglée" : "En attente"}</small>}
                </td>
                <td>{formaterJour(f.dateEmission)}</td>
                <td>{f.destinataire.nom}</td>
                <td>{formaterMontant(f.montantCentimes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
