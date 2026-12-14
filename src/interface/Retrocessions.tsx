import { useState } from "react";
import { formaterMontant, messageDe, useDonnee } from "./outils";

const moisEnCours = () => new Date().toLocaleDateString("sv-SE").slice(0, 7);

/** Ce que le titulaire doit à chaque remplaçant pour un mois. Le taux se règle ici. */
export function Retrocessions() {
  const [mois, setMois] = useState(moisEnCours);
  const [version, setVersion] = useState(0);
  const [echec, setEchec] = useState("");
  const { donnee: lignes, erreur } = useDonnee(() => window.coeur.retrocessions(mois), [mois, version]);

  async function regler(id: number, texte: string) {
    setEchec("");
    try {
      await window.coeur.reglerRetrocession(id, Number(texte));
      setVersion((v) => v + 1);
    } catch (e) {
      setEchec(messageDe(e));
    }
  }

  return (
    <section className="carte" aria-labelledby="titre-retrocessions">
      <h2 id="titre-retrocessions">Rétrocession des remplaçants</h2>
      <p>
        <label>
          Mois{" "}
          <input type="month" value={mois} onChange={(e) => e.target.value && setMois(e.target.value)} />
        </label>
      </p>
      {echec && <p role="alert">{echec}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {lignes && lignes.length === 0 && <p>Aucun remplaçant n'a travaillé ce mois-ci.</p>}
      {lignes && lignes.length > 0 && (
        <table className="lecture">
          <thead>
            <tr>
              <th scope="col">Remplaçant</th>
              <th scope="col">Taux (%)</th>
              <th scope="col">Séances</th>
              <th scope="col">Encaissé</th>
              <th scope="col">Rétrocession</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.praticienId}>
                <th scope="row">{l.nom}</th>
                <td>
                  <input
                    key={`${l.praticienId}-${l.tauxPourcent}`}
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    defaultValue={l.tauxPourcent}
                    aria-label={`Taux de rétrocession de ${l.nom}`}
                    style={{ width: "5em" }}
                    onBlur={(e) => e.target.value !== String(l.tauxPourcent) && regler(l.praticienId, e.target.value)}
                  />
                </td>
                <td>{l.nombreSeances}</td>
                <td>{formaterMontant(l.encaisseCentimes)}</td>
                <td>
                  <strong>{formaterMontant(l.retrocessionCentimes)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p>
        L'encaissé suit la date de règlement ; une facture annulée n'y figure pas. Le taux en vigueur s'applique
        à tous les mois affichés.
      </p>
    </section>
  );
}
