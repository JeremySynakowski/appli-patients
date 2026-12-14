import { useState } from "react";
import type { Aller } from "./App";
import { Badge, Tuile, Tuiles } from "./Composants";
import { FacturesFiltrees } from "./FacturesFiltrees";
import { formaterMontant, messageDe, modesDeReglement, useDonnee } from "./outils";
import { Retrocessions } from "./Retrocessions";
import type { CoherenceSeances } from "../coeur/types";
import { periodeInitiale, SelecteurPeriode, type Periode } from "./SelecteurPeriode";

const verdicts = {
  coherent: { badge: "reglee", titre: "Cohérent", phrase: "Le total facturé correspond au nombre de séances." },
  moins_facture: { badge: "attente", titre: "Moins facturé que prévu", phrase: "Il manque du facturé pour ces séances." },
  plus_facture: { badge: "annulee", titre: "Plus facturé que prévu", phrase: "Il y a plus de facturé que ces séances n'en rapportent." },
} as const;

/** Le nombre de séances de la période face au total facturé : les deux racontent-ils la même chose ? */
function Coherence({ c, totalCentimes }: { c: CoherenceSeances; totalCentimes: number }) {
  const v = verdicts[c.etat];
  return (
    <section className="carte" aria-labelledby="titre-coherence">
      <h2 id="titre-coherence">Séances et facturé</h2>
      <p>
        <Badge etat={v.badge}>{v.titre}</Badge> {v.phrase}
      </p>
      <p>
        {c.nombre} séance{c.nombre > 1 ? "s" : ""} au tarif proposé : {formaterMontant(c.attenduCentimes)} attendus, pour{" "}
        {formaterMontant(totalCentimes)} facturés
        {c.ecartCentimes !== 0 && ` (${c.ecartCentimes > 0 ? "+" : "−"}${formaterMontant(Math.abs(c.ecartCentimes))})`}.
      </p>
      {c.sansFacture > 0 && (
        <p className="discrete">
          {c.sansFacture} séance{c.sansFacture > 1 ? "s" : ""} de la période {c.sansFacture > 1 ? "n'ont" : "n'a"} pas de facture. Le
          facturé de la période compte aussi les séances des mois voisins facturées pendant ces dates.
        </p>
      )}
    </section>
  );
}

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
            <Tuile libelle="Séances" valeur={compta.seances.nombre} />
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

          <Coherence c={compta.seances} totalCentimes={compta.totalFactureCentimes} />

          <section className="carte">
          <h2>Par praticien</h2>
          <table className="lecture">
            <thead>
              <tr>
                <th scope="col">Praticien</th>
                <th scope="col" className="nombre">Séances</th>
                <th scope="col" className="nombre">Factures</th>
                <th scope="col" className="nombre">Facturé</th>
                <th scope="col" className="nombre">Encaissé</th>
              </tr>
            </thead>
            <tbody>
              {compta.parPraticien.map((p) => (
                <tr key={p.praticienId}>
                  <td>{p.nom}</td>
                  <td className="nombre">{p.nombreSeances}</td>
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
          <FacturesFiltrees aller={aller} du={du} au={au} etatImpose="reglees" />
        </>
      )}
    </>
  );
}
