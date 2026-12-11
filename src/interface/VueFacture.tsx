import type { Aller } from "./App";
import { formaterJour, formaterMontant, useDonnee } from "./outils";

export function VueFacture({ id, aller }: { id: number; aller: Aller }) {
  const { donnee: facture, erreur } = useDonnee(() => window.coeur.lireFacture(id), [id]);

  if (erreur) return <p role="alert">{erreur}</p>;
  if (!facture) return null;
  const { praticien, destinataire } = facture;

  return (
    <>
      <button className="lien" onClick={() => aller({ nom: "factures" })}>
        ← Toutes les factures
      </button>
      <h1>Facture {facture.numero}</h1>
      <article className="carte facture">
        <div className="parties">
          <address>
            <strong>{praticien.nom}</strong>
            <br />
            {praticien.adresse}
            <br />
            {praticien.codePostal} {praticien.ville}
            {praticien.siret && (
              <>
                <br />
                SIRET : {praticien.siret}
              </>
            )}
            <br />
            N° professionnel : {praticien.numeroProfessionnel}
          </address>
          <address>
            <strong>{destinataire.nom}</strong>
            <br />
            {destinataire.adresse}
            <br />
            {destinataire.codePostal} {destinataire.ville}
          </address>
        </div>
        <p>Émise le {formaterJour(facture.dateEmission)}</p>
        {facture.patient !== destinataire.nom && <p>Patient : {facture.patient}</p>}
        <table>
          <tbody>
            <tr>
              <td>{facture.libelle}</td>
              <td>{formaterMontant(facture.montantCentimes)}</td>
            </tr>
            <tr>
              <th scope="row">Total</th>
              <th>{formaterMontant(facture.montantCentimes)}</th>
            </tr>
          </tbody>
        </table>
        <p>{facture.mentionTva}</p>
      </article>
      {facture.patientId !== null && (
        <button className="secondaire" onClick={() => aller({ nom: "patient", id: facture.patientId! })}>
          Voir la fiche du patient
        </button>
      )}
    </>
  );
}
