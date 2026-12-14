import { useState } from "react";
import type { LigneCompta } from "../coeur/types";
import type { Aller } from "./App";
import { Badge, Tuile, Tuiles } from "./Composants";
import { formaterJour, formaterMontant, messageDe, modesDeReglement, useDonnee } from "./outils";
import { Retrocessions } from "./Retrocessions";
import { periodeDe, raccourcis, type Raccourci } from "./periodes";

function Pastille({ ligne }: { ligne: LigneCompta }) {
  return ligne.reglement ? (
    <Badge etat="reglee">
      {modesDeReglement[ligne.reglement.mode]} · {formaterMontant(ligne.montantCentimes)}
    </Badge>
  ) : (
    <Badge etat="attente">En attente</Badge>
  );
}

function Lignes({ lignes, aller }: { lignes: LigneCompta[]; aller: Aller }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Patient</th>
          <th scope="col" className="nombre">
            Montant
          </th>
          <th scope="col">Praticien</th>
          <th scope="col">Numéro</th>
          <th scope="col">Règlement</th>
        </tr>
      </thead>
      <tbody>
        {lignes.map((l) => (
          <tr key={l.id} onClick={() => aller({ nom: "facture", id: l.id })}>
            <td>{formaterJour(l.date)}</td>
            <td>{l.patient}</td>
            <td className="nombre">{formaterMontant(l.montantCentimes)}</td>
            <td>{l.praticienNom}</td>
            <td>
              <button className="lien">{l.numero}</button>
            </td>
            <td>
              <Pastille ligne={l} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Les montants d'une période choisie. Par défaut : le mois en cours. */
export function Compta({ aller }: { aller: Aller }) {
  const [raccourci, setRaccourci] = useState<Raccourci | "Personnalisé">("Ce mois-ci");
  const [{ du, au }, setPeriode] = useState(() => periodeDe("Ce mois-ci"));
  const [message, setMessage] = useState("");
  const [echec, setEchec] = useState("");
  const { donnee: compta, erreur } = useDonnee(() => window.coeur.compta(du, au), [du, au]);

  function choisir(nom: Raccourci | "Personnalisé", periode?: { du: string; au: string }) {
    setMessage("");
    setEchec("");
    setRaccourci(nom);
    if (periode) setPeriode(periode);
  }

  async function exporter() {
    setMessage("");
    setEchec("");
    try {
      const chemin = await window.systeme.choisirExcel(`Compta du ${du} au ${au}`);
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
        <h1>Compta</h1>
        <div className="actions">
          <button className="principal" onClick={exporter} disabled={!compta || Boolean(erreur)}>
            Exporter en Excel
          </button>
          <button className="secondaire" onClick={() => aller({ nom: "remises" })}>
            Remises en banque
          </button>
        </div>
      </div>
      <div className="actions periodes">
        {raccourcis.map(([nom]) => (
          <button
            key={nom}
            className="secondaire"
            aria-pressed={raccourci === nom}
            onClick={() => choisir(nom, periodeDe(nom))}
          >
            {nom}
          </button>
        ))}
        <button
          className="secondaire"
          aria-pressed={raccourci === "Personnalisé"}
          onClick={() => choisir("Personnalisé")}
        >
          Personnalisé
        </button>
      </div>
      <div className="actions periodes">
        <label>
          Du
          <input type="date" value={du} onChange={(e) => choisir("Personnalisé", { du: e.target.value, au })} />
        </label>
        <label>
          Au
          <input type="date" value={au} onChange={(e) => choisir("Personnalisé", { du, au: e.target.value })} />
        </label>
      </div>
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
          <p className="modes">
            {Object.entries(modesDeReglement)
              .map(
                ([mode, libelle]) =>
                  `${libelle} : ${formaterMontant(compta.encaisse.parMode[mode as keyof typeof modesDeReglement])}`,
              )
              .join(" · ")}
          </p>

          <h2>Par praticien</h2>
          <table className="lecture">
            <thead>
              <tr>
                <th scope="col">Praticien</th>
                <th scope="col">Factures</th>
                <th scope="col">Facturé</th>
                <th scope="col">Encaissé</th>
              </tr>
            </thead>
            <tbody>
              {compta.parPraticien.map((p) => (
                <tr key={p.praticienId}>
                  <td>{p.nom}</td>
                  <td>{p.nombreFactures}</td>
                  <td>{formaterMontant(p.factureCentimes)}</td>
                  <td>{formaterMontant(p.encaisseCentimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <Retrocessions />

          <h2>En attente de règlement</h2>
          {compta.enAttente.length === 0 ? (
            <p>Aucune facture de la période n'est en attente.</p>
          ) : (
            <Lignes lignes={compta.enAttente} aller={aller} />
          )}

          <h2>Factures de la période</h2>
          {compta.factures.length === 0 ? (
            <p>Aucune facture sur la période.</p>
          ) : (
            <Lignes lignes={compta.factures} aller={aller} />
          )}

          {compta.annulations.length > 0 && (
            <>
              <h2>Factures annulées</h2>
              <p>Elles ne comptent dans aucun total.</p>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Facture</th>
                    <th scope="col">Patient</th>
                    <th scope="col">Montant</th>
                    <th scope="col">Annulation</th>
                  </tr>
                </thead>
                <tbody>
                  {compta.annulations.map((a) => (
                    <tr key={a.id} onClick={() => aller({ nom: "facture", id: a.facture.id })}>
                      <td>
                        <button className="lien">{a.facture.numero}</button> du {formaterJour(a.facture.date)}
                      </td>
                      <td>{a.facture.patient}</td>
                      <td>{formaterMontant(a.facture.montantCentimes)}</td>
                      <td>
                        {a.numero} du {formaterJour(a.date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </>
  );
}
