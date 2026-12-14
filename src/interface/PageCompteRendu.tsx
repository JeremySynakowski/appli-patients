import { useState } from "react";
import logo from "../../assets/logo.webp";
import type { Aller } from "./App";
import { formaterJour, messageDe, useDonnee } from "./outils";

/** Le compte rendu d'une séance, avec l'en-tête du cabinet : imprimable, ou enregistré en PDF. */
export function PageCompteRendu({ seanceId, patientId, aller }: { seanceId: number; patientId: number; aller: Aller }) {
  const { donnee: cr, erreur } = useDonnee(() => window.coeur.compteRendu(seanceId), [seanceId]);
  const [message, setMessage] = useState("");
  const [echec, setEchec] = useState("");

  const retour = (
    <button className="lien" onClick={() => aller({ nom: "patient", id: patientId })}>
      ← Fiche du patient
    </button>
  );
  if (erreur) return <p role="alert">{erreur}</p>;
  if (!cr) return null;
  const { cabinet } = cr;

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
      const chemin = await window.systeme.enregistrerPdf(`Compte rendu du ${cr.date}`);
      return chemin && `PDF enregistré : ${chemin}`;
    });
  const imprimer = () => executer(async () => (await window.systeme.imprimer(), ""));

  return (
    <>
      {retour}
      <img className="a-imprimer" src={logo} alt="" width={284} height={66} />
      <div className="titre">
        <h1>Compte rendu</h1>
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
      <article className="carte compte-rendu">
        <address>
          <strong>{cabinet.nom}</strong>
          <br />
          {cabinet.adresse}
          <br />
          {cabinet.codePostal} {cabinet.ville}
          {cabinet.siret && (
            <>
              <br />
              SIRET : {cabinet.siret}
            </>
          )}
          <br />
          N° professionnel : {cabinet.numeroProfessionnel}
        </address>
        <p>
          <strong>{cr.patient}</strong>
          <br />
          Séance du {formaterJour(cr.date)}
          {cr.typeNom && <> · {cr.typeNom}</>}
          {cr.praticienNom !== cabinet.nom && <> · par {cr.praticienNom}</>}
        </p>
        <p>
          <strong>Motif :</strong> {cr.motif}
        </p>
        <p className="texte-libre">{cr.texte || "Pas de compte rendu."}</p>
      </article>
    </>
  );
}
