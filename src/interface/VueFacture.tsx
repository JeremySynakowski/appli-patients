import { useNotifier } from "./Notifications";
import { useState } from "react";
import logo from "../../assets/logo.webp";
import type { Aller } from "./App";
import { Reglement } from "./Reglement";
import { formaterJour, formaterMontant, messageDe, modesDeReglement, useDonnee } from "./outils";
import { useSession } from "./Session";

export function VueFacture({ id, aller }: { id: number; aller: Aller }) {
  // Change après un règlement, pour relire la facture.
  const notifier = useNotifier();
  const [version, setVersion] = useState(0);
  const { estAdmin } = useSession();
  const { donnee: facture, erreur } = useDonnee(() => window.coeur.lireFacture(id), [id, version]);
  const [message, setMessage] = useState("");
  const [echec, setEchec] = useState("");
  const [confirmation, setConfirmation] = useState(false);

  if (erreur) return <p role="alert">{erreur}</p>;
  if (!facture) return null;
  const { praticien, destinataire, annule, annuleePar } = facture;
  const titre = annule ? `Annulation de la facture n° ${annule.numero}` : `Facture ${facture.numero}`;

  async function annuler() {
    setEchec("");
    try {
      const annulation = await window.coeur.annulerFacture(id);
      notifier(`Facture annulée par l'avoir ${annulation.numero}`);
      aller({ nom: "facture", id: annulation.id });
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
      const chemin = await window.systeme.enregistrerPdf(titre);
      return chemin && `PDF enregistré : ${chemin}`;
    });
  const imprimer = () => executer(async () => (await window.systeme.imprimer(), ""));

  return (
    <>
      {estAdmin && (
        <button className="lien" onClick={() => aller({ nom: "factures" })}>
          ← Toutes les factures
        </button>
      )}
      <img className="a-imprimer" src={logo} alt="" width={284} height={66} />
      <div className="titre">
        <h1>
          {annule ? (
            <>
              Annulation de la facture <span className="insecable">n° {annule.numero}</span>
            </>
          ) : (
            titre
          )}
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
            le document n° {annuleePar.numero}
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
        {/* L'annulation a son propre numéro, dans la même suite que les factures. */}
        {annule && <p>Document n° {facture.numero}</p>}
        <p>
          {annule ? "Émis" : "Émise"} le {formaterJour(facture.dateEmission)}
        </p>
        {facture.patient !== destinataire.nom && <p>Patient : {facture.patient}</p>}
        {facture.remplacant && (
          <p>
            Séance assurée par {facture.remplacant}, en remplacement de {praticien.nom}
          </p>
        )}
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
        {facture.reglement && (
          <p>
            Réglée le {formaterJour(facture.reglement.date)} · {modesDeReglement[facture.reglement.mode]}
          </p>
        )}
      </article>
      {/* Les règlements et les annulations restent au titulaire. */}
      {estAdmin && <Reglement facture={facture} apres={() => setVersion(version + 1)} />}
      {confirmation && (
        <div className="actions non-imprime" role="alert">
          <span>Annuler la facture {facture.numero} ? C'est définitif.</span>
          <button className="danger plein" onClick={annuler}>
            Oui, annuler la facture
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
        {estAdmin && !annule && !annuleePar && !confirmation && (
          <button className="danger" onClick={() => setConfirmation(true)}>
            Annuler la facture
          </button>
        )}
      </div>
    </>
  );
}
