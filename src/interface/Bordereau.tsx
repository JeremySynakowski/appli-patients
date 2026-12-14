import { useState } from "react";
import logo from "../../assets/logo.webp";
import type { Aller } from "./App";
import { formaterJour, formaterMontant, messageDe, modesDeReglement, useDonnee } from "./outils";

/** Le bordereau d'une remise : imprimable, ou enregistré en PDF. Ni information médicale, ni séance. */
export function Bordereau({ id, aller }: { id: number; aller: Aller }) {
  const { donnee: remise, erreur } = useDonnee(() => window.coeur.lireRemise(id), [id]);
  const praticien = useDonnee(() => window.coeur.lirePraticien(), []).donnee;
  const [message, setMessage] = useState("");
  const [echec, setEchec] = useState("");

  if (erreur) return <p role="alert">{erreur}</p>;
  if (!remise) return null;
  const titre = `Remise en banque n° ${remise.id}`;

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
      const chemin = await window.systeme.enregistrerPdf(`Remise ${remise.id} du ${remise.date}`);
      return chemin && `PDF enregistré : ${chemin}`;
    });
  const imprimer = () => executer(async () => (await window.systeme.imprimer(), ""));

  return (
    <>
      <button className="lien" onClick={() => aller({ nom: "remises" })}>
        ← Remises en banque
      </button>
      <img className="a-imprimer" src={logo} alt="" width={284} height={66} />
      <div className="titre">
        <h1>{titre}</h1>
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
      <article className="carte bordereau">
        {praticien?.nom && <p>{praticien.nom}</p>}
        <p>Remise du {formaterJour(remise.date)}</p>
        <table>
          <thead>
            <tr>
              <th scope="col">Mode</th>
              <th scope="col">Réglé le</th>
              <th scope="col">Patient</th>
              <th scope="col">Facture</th>
              <th scope="col">Montant</th>
            </tr>
          </thead>
          <tbody>
            {remise.lignes.map((l) => (
              <tr key={l.factureId}>
                <td>{modesDeReglement[l.mode]}</td>
                <td>{formaterJour(l.date)}</td>
                <td>{l.patient}</td>
                <td>{l.numero}</td>
                <td>{formaterMontant(l.montantCentimes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Chèques : <strong>{remise.nombreCheques}</strong> pour {formaterMontant(remise.chequesCentimes)}
        </p>
        <p>
          Espèces : <strong>{formaterMontant(remise.especesCentimes)}</strong>
        </p>
        <p>
          Total remis : <strong>{formaterMontant(remise.totalCentimes)}</strong>
        </p>
      </article>
    </>
  );
}
