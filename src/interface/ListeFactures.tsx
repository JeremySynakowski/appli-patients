import type { Aller } from "./App";
import { formaterJour, formaterMontant, useDonnee } from "./outils";

export function ListeFactures({ aller }: { aller: Aller }) {
  const { donnee: factures, erreur } = useDonnee(() => window.coeur.listerFactures(), []);

  return (
    <>
      <h1>Factures</h1>
      {erreur && <p role="alert">{erreur}</p>}
      {factures?.length === 0 && (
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
