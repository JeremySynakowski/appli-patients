import { useState } from "react";
import logo from "../../assets/logo.webp";
import type { Aller } from "./App";
import { formaterJour, formaterMontant, messageDe, useDonnee } from "./outils";

export function VueFacture({ id, aller }: { id: number; aller: Aller }) {
  const { donnee: facture, erreur } = useDonnee(() => window.coeur.lireFacture(id), [id]);
  const [message, setMessage] = useState("");
  const [echec, setEchec] = useState("");

  if (erreur) return <p role="alert">{erreur}</p>;
  if (!facture) return null;
  const { praticien, destinataire } = facture;

  async function executer(action: () => Promise<string>) {
    setMessage("");
    setEchec("");
    try {
      setMessage(await action());
    } catch (e) {
      setEchec(messageDe(e));
    }
  }

  const enregistrerPdf = () =>
    executer(async () => {
      const chemin = await window.systeme.enregistrerPdf(`Facture ${facture.numero}`);
      return chemin && `PDF enregistré : ${chemin}`;
    });
  const imprimer = () => executer(async () => (await window.systeme.imprimer(), ""));

  return (
    <>
      <button className="lien" onClick={() => aller({ nom: "factures" })}>
        ← Toutes les factures
      </button>
      <img className="a-imprimer" src={logo} alt="" width={284} height={66} />
      <div className="titre">
        <h1>Facture {facture.numero}</h1>
        <div className="actions non-imprime">
          <button className="principal" onClick={enregistrerPdf}>
            Enregistrer en PDF
          </button>
          <button className="secondaire" onClick={imprimer}>
            Imprimer
          </button>
        </div>
      </div>
      {message && <p role="status" className="non-imprime">{message}</p>}
      {echec && <p role="alert" className="non-imprime">{echec}</p>}
      <article className="carte facture">
        <div className="parties">
          <address>
            <strong>{praticien.nom}</strong>
            <br />
            {praticien.adresse}
            <br />
            {praticien.codePostal} {praticien.ville}
            <br />
            SIRET : {praticien.siret}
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
