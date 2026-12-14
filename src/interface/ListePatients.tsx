import { useState } from "react";
import type { Aller } from "./App";
import { EtatVide } from "./Composants";
import { formaterJour, useDonnee } from "./outils";

export function ListePatients({ aller }: { aller: Aller }) {
  const [recherche, setRecherche] = useState("");
  const [archives, setArchives] = useState(false);
  const { donnee: patients, erreur } = useDonnee(
    () => (archives ? window.coeur.listerPatientsArchives(recherche) : window.coeur.listerPatients(recherche)),
    [recherche, archives],
  );

  return (
    <>
      <div className="titre">
        <h1>Patients</h1>
        <button className="principal" onClick={() => aller({ nom: "nouveauPatient" })}>
          Nouveau patient
        </button>
      </div>
      {erreur && <p role="alert">{erreur}</p>}
      <label className="recherche">
        Rechercher un patient
        <input
          type="search"
          name="recherche"
          placeholder="Nom ou prénom"
          autoFocus
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
      </label>
      <label className="case">
        <input type="checkbox" checked={archives} onChange={(e) => setArchives(e.target.checked)} />
        Voir les patients archivés
      </label>
      {patients?.length === 0 && (
        <EtatVide
          action={
            !recherche.trim() &&
            !archives && (
              <button className="principal" onClick={() => aller({ nom: "nouveauPatient" })}>
                Créer le premier patient
              </button>
            )
          }
        >
          {recherche.trim()
            ? `Aucun patient ne correspond à « ${recherche.trim()} ».`
            : archives
              ? "Aucun patient archivé."
              : "Aucun patient pour le moment."}
        </EtatVide>
      )}
      {patients && patients.length > 0 && (
        <table>
          <thead>
            <tr>
              <th scope="col">Nom</th>
              <th scope="col">Prénom</th>
              <th scope="col">Naissance</th>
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
                <td>{formaterJour(p.dateNaissance)}</td>
                <td>{p.telephone}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
