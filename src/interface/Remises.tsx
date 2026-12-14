import { useState } from "react";
import type { Aller } from "./App";
import { formaterJour, formaterMontant, messageDe, modesDeReglement, useDonnee } from "./outils";

const aujourdhui = () => new Date().toLocaleDateString("sv-SE");

/** Les chèques et espèces à porter à la banque, et les remises déjà faites. */
export function Remises({ aller }: { aller: Aller }) {
  const [version, setVersion] = useState(0);
  const [choisis, setChoisis] = useState<number[]>([]);
  const [date, setDate] = useState(aujourdhui);
  const [echec, setEchec] = useState("");
  const { donnee: aRemettre, erreur } = useDonnee(() => window.coeur.reglementsARemettre(), [version]);
  const { donnee: remises } = useDonnee(() => window.coeur.listerRemises(), [version]);

  const lignes = aRemettre ?? [];
  const total = lignes.filter((l) => choisis.includes(l.factureId)).reduce((t, l) => t + l.montantCentimes, 0);

  function basculer(id: number) {
    setChoisis((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  }

  async function creer() {
    setEchec("");
    try {
      const remise = await window.coeur.creerRemise(date, choisis);
      setChoisis([]);
      setVersion((v) => v + 1);
      aller({ nom: "remise", id: remise.id });
    } catch (e) {
      setEchec(messageDe(e));
    }
  }

  return (
    <>
      <button className="lien" onClick={() => aller({ nom: "compta" })}>
        ← Comptabilité
      </button>
      <h1>Remises en banque</h1>
      {erreur && <p role="alert">{erreur}</p>}
      <h2>Chèques et espèces à remettre</h2>
      {aRemettre && lignes.length === 0 ? (
        <p>Aucun chèque ni espèces en attente de remise.</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <span className="invisible">Choisir</span>
                </th>
                <th scope="col">Réglé le</th>
                <th scope="col">Patient</th>
                <th scope="col">Facture</th>
                <th scope="col">Mode</th>
                <th scope="col">Montant</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.factureId}>
                  <td>
                    <input
                      type="checkbox"
                      checked={choisis.includes(l.factureId)}
                      onChange={() => basculer(l.factureId)}
                      aria-label={`Remettre le règlement de la facture ${l.numero}`}
                    />
                  </td>
                  <td>{formaterJour(l.date)}</td>
                  <td>{l.patient}</td>
                  <td>{l.numero}</td>
                  <td>{modesDeReglement[l.mode]}</td>
                  <td>{formaterMontant(l.montantCentimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="actions periodes">
            <button className="secondaire" onClick={() => setChoisis(lignes.map((l) => l.factureId))}>
              Tout sélectionner
            </button>
            <label>
              Date de la remise
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <button className="principal" disabled={choisis.length === 0} onClick={creer}>
              Créer la remise ({formaterMontant(total)})
            </button>
          </div>
          {echec && <p role="alert">{echec}</p>}
        </>
      )}

      <h2>Remises faites</h2>
      {remises && remises.length === 0 ? (
        <p>Aucune remise pour le moment.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">Remise</th>
              <th scope="col">Date</th>
              <th scope="col">Chèques</th>
              <th scope="col">Espèces</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {remises?.map((r) => (
              <tr key={r.id} onClick={() => aller({ nom: "remise", id: r.id })}>
                <td>
                  <button className="lien">Remise n° {r.id}</button>
                </td>
                <td>{formaterJour(r.date)}</td>
                <td>
                  {r.nombreCheques} · {formaterMontant(r.chequesCentimes)}
                </td>
                <td>{formaterMontant(r.especesCentimes)}</td>
                <td>{formaterMontant(r.totalCentimes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
