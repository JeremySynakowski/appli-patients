import { useState } from "react";
import type { TriPatients } from "../coeur/types";
import type { Aller } from "./App";
import { EtatVide } from "./Composants";
import { formaterAge, formaterJour, useDonnee } from "./outils";

const colonnesTriables: Array<{ tri: TriPatients; libelle: string }> = [
  { tri: "nom", libelle: "Nom" },
  { tri: "age", libelle: "Âge" },
  { tri: "derniereSeance", libelle: "Dernière séance" },
];

export function ListePatients({ aller, recherche, effacer }: { aller: Aller; recherche: string; effacer: () => void }) {
  const [archives, setArchives] = useState(false);
  const [tri, setTri] = useState<TriPatients>("nom");
  const texte = recherche.trim();
  const { donnee: patients, erreur } = useDonnee(
    () => window.coeur.resumesPatients(recherche, archives, tri),
    [recherche, archives, tri],
  );

  const entete = (tri_: TriPatients) => {
    const colonne = colonnesTriables.find((c) => c.tri === tri_)!;
    return (
      <th scope="col" aria-sort={tri === tri_ ? "ascending" : "none"}>
        <button className="tri" aria-pressed={tri === tri_} onClick={() => setTri(tri_)}>
          {colonne.libelle}
          {tri === tri_ && <span aria-hidden="true"> ▾</span>}
        </button>
      </th>
    );
  };

  return (
    <>
      <div className="titre">
        <h1>Patients</h1>
        <button className="principal" onClick={() => aller({ nom: "nouveauPatient" })}>
          Nouveau patient
        </button>
      </div>
      {erreur && <p role="alert">{erreur}</p>}
      <div className="barre-liste">
        {texte ? (
          <p>
            Résultats pour « {texte} »{" "}
            <button className="lien" onClick={effacer}>
              Effacer la recherche
            </button>
          </p>
        ) : (
          <p className="discrete">Pour chercher un patient, utilisez la recherche du menu.</p>
        )}
        <label className="case">
          <input type="checkbox" checked={archives} onChange={(e) => setArchives(e.target.checked)} />
          Voir les patients archivés
        </label>
      </div>
      {patients?.length === 0 && (
        <EtatVide
          action={
            !texte &&
            !archives && (
              <button className="principal" onClick={() => aller({ nom: "nouveauPatient" })}>
                Créer le premier patient
              </button>
            )
          }
        >
          {texte
            ? `Aucun patient ne correspond à « ${texte} ».`
            : archives
              ? "Aucun patient archivé."
              : "Aucun patient pour le moment."}
        </EtatVide>
      )}
      {patients && patients.length > 0 && (
        <table>
          <thead>
            <tr>
              {entete("nom")}
              <th scope="col">Prénom</th>
              {entete("age")}
              {entete("derniereSeance")}
              <th scope="col">Téléphone</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p) => (
              <tr key={p.id} onClick={() => aller({ nom: "patient", id: p.id })}>
                <td>
                  <button className="lien">{p.nom}</button>
                </td>
                <td>{p.prenom}</td>
                <td>{p.ageEnMois === null ? "—" : formaterAge(p.ageEnMois)}</td>
                <td>{p.derniereSeance ? formaterJour(p.derniereSeance) : "Jamais vu"}</td>
                <td>{p.telephone}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
