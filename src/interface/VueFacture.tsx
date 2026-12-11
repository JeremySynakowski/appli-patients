import { useState } from "react";
import logo from "../../assets/logo.webp";
import type { Aller } from "./App";
import { Reglement } from "./Reglement";
import { formaterJour, formaterMontant, messageDe, useDonnee } from "./outils";

export function VueFacture({ id, aller }: { id: number; aller: Aller }) {
  // Change après un règlement, pour relire la facture.
  const [version, setVersion] = useState(0);
  const { donnee: facture, erreur } = useDonnee(() => window.coeur.lireFacture(id), [id, version]);
  const [message, setMessage] = useState("");
  const [echec, setEchec] = useState("");
  const [confirmation, setConfirmation] = useState(false);

  if (erreur) return <p role="alert">{erreur}</p>;
  if (!facture) return null;
  const { praticien, destinataire, annule, annuleePar } = facture;
  const nature = annule ? "Avoir" : "Facture";

  async function annuler() {
    setEchec("");
    try {
      const avoir = await window.coeur.annulerFacture(id);
      aller({ nom: "facture", id: avoir.id });
    } catch (e) {
      setEchec(messageDe(e));
      setConfirmation(false);
    }
  }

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
      const chemin = await window.systeme.enregistrerPdf(`${nature} ${facture.numero}`);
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
        <h1>
          {nature} {facture.numero}
        </h1>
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
      {annuleePar && (
        <p className="avertissement non-imprime">
          Cette facture a été annulée par{" "}
          <button className="lien" onClick={() => aller({ nom: "facture", id: annuleePar.id })}>
            l'avoir {annuleePar.numero}
          </button>
          .
        </p>
      )}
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
            {destinataire.adresse && (
              <>
                <br />
                {destinataire.adresse}
              </>
            )}
            <br />
            {destinataire.codePostal} {destinataire.ville}
          </address>
        </div>
        <p>
          {annule ? "Émis" : "Émise"} le {formaterJour(facture.dateEmission)}
        </p>
        {annule && <p>Annule la facture {annule.numero}</p>}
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
      <Reglement facture={facture} apres={() => setVersion(version + 1)} />
      {confirmation && (
        <div className="actions non-imprime" role="alert">
          <span>Annuler la facture {facture.numero} par un avoir ? C'est définitif.</span>
          <button className="principal" onClick={annuler}>
            Oui, créer l'avoir
          </button>
          <button className="secondaire" onClick={() => setConfirmation(false)}>
            Non
          </button>
        </div>
      )}
      <div className="actions">
        {facture.patientId !== null && (
          <button className="secondaire" onClick={() => aller({ nom: "patient", id: facture.patientId! })}>
            Voir la fiche du patient
          </button>
        )}
        {!annule && !annuleePar && !confirmation && (
          <button className="lien" onClick={() => setConfirmation(true)}>
            Annuler par un avoir
          </button>
        )}
      </div>
    </>
  );
}
