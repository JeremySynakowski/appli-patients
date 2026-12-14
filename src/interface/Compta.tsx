import { useState } from "react";
import type { Aller } from "./App";
import { Tuile, Tuiles } from "./Composants";
import { FacturesFiltrees } from "./FacturesFiltrees";
import { formaterMontant, messageDe, modesDeReglement, useDonnee } from "./outils";
import { Retrocessions } from "./Retrocessions";
import { periodeInitiale, SelecteurPeriode, type Periode } from "./SelecteurPeriode";

/** Les montants d'une période choisie. Par défaut : le mois en cours. */
export function Compta({ aller }: { aller: Aller }) {
  const [periode, setPeriode] = useState<Periode>(() => periodeInitiale("Ce mois-ci"));
  const { du, au } = periode;
  const [message, setMessage] = useState("");
  const [echec, setEchec] = useState("");
  const { donnee: compta, erreur } = useDonnee(() => window.coeur.compta(du, au), [du, au]);

  function choisir(suivante: Periode) {
    setMessage("");
    setEchec("");
    setPeriode(suivante);
  }

  async function exporter() {
    setMessage("");
    setEchec("");
    try {
      const chemin = await window.systeme.choisirExcel(`Comptabilité du ${du} au ${au}`);
      if (!chemin) return;
      await window.coeur.exporterCompta(du, au, chemin);
      setMessage(`Fichier Excel enregistré : ${chemin}`);
    } catch (e) {
      setEchec(messageDe(e));
    }
  }

  return (
    <>
      <div className="titre">
        <h1>Comptabilité</h1>
        <div className="actions">
          <button className="principal" onClick={exporter} disabled={!compta || Boolean(erreur)}>
            Exporter en Excel
          </button>
          <button className="secondaire" onClick={() => aller({ nom: "remises" })}>
            Remises en banque
          </button>
        </div>
      </div>
      <SelecteurPeriode periode={periode} changer={choisir} />
      {message && <p role="status">{message}</p>}
      {echec && <p role="alert">{echec}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {!erreur && compta && (
        <>
          <Tuiles>
            <Tuile libelle="Total facturé" valeur={formaterMontant(compta.totalFactureCentimes)} />
            <Tuile libelle="Total encaissé" valeur={formaterMontant(compta.encaisse.totalCentimes)} />
            <Tuile
              libelle="En attente de règlement"
              valeur={formaterMontant(compta.totalEnAttenteCentimes)}
            />
          </Tuiles>
          <Tuiles>
            {Object.entries(modesDeReglement).map(([mode, libelle]) => (
              <Tuile
                key={mode}
                libelle={`Encaissé : ${libelle.toLowerCase()}`}
                valeur={formaterMontant(compta.encaisse.parMode[mode as keyof typeof modesDeReglement])}
              />
            ))}
          </Tuiles>

          <section className="carte">
          <h2>Par praticien</h2>
          <table className="lecture">
            <thead>
              <tr>
                <th scope="col">Praticien</th>
                <th scope="col" className="nombre">Factures</th>
                <th scope="col" className="nombre">Facturé</th>
                <th scope="col" className="nombre">Encaissé</th>
              </tr>
            </thead>
            <tbody>
              {compta.parPraticien.map((p) => (
                <tr key={p.praticienId}>
                  <td>{p.nom}</td>
                  <td className="nombre">{p.nombreFactures}</td>
                  <td className="nombre">{formaterMontant(p.factureCentimes)}</td>
                  <td className="nombre">{formaterMontant(p.encaisseCentimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </section>

          <Retrocessions />

          <h2>Factures de la période</h2>
          <p className="discrete">
            Les factures annulées et leurs avoirs ne comptent dans aucun total ; le filtre « Annulées et avoirs » les
            montre.
          </p>
          <FacturesFiltrees aller={aller} du={du} au={au} />
        </>
      )}
    </>
  );
}
