import { useState } from "react";
import type { Relation } from "../coeur/types";
import type { Aller } from "./App";
import { messageDe, useDonnee } from "./outils";

const libelles: Record<Relation, string> = {
  parent: "Parent",
  enfant: "Enfant",
  conjoint: "Conjoint",
  fratrie: "Frère ou sœur",
  recommande_par: "Recommandé par",
  a_recommande: "A recommandé",
};

/** Les liens de cette fiche avec d'autres, visibles et cliquables des deux côtés. */
export function Liens({ patientId, aller, ancienResponsable }: { patientId: number; aller: Aller; ancienResponsable?: string }) {
  const [version, setVersion] = useState(0);
  const [recherche, setRecherche] = useState("");
  const [choisi, setChoisi] = useState<{ id: number; nom: string }>();
  const [relation, setRelation] = useState<Relation>("parent");
  const [erreur, setErreur] = useState("");
  const texte = recherche.trim();
  const { donnee: liens, erreur: erreurLecture } = useDonnee(() => window.coeur.listerLiens(patientId), [patientId, version]);
  const { donnee: trouves } = useDonnee(
    async () => (texte ? (await window.coeur.listerPatients(texte)).filter((p) => p.id !== patientId).slice(0, 6) : []),
    [texte, patientId],
  );

  async function executer(operation: () => Promise<unknown>) {
    setErreur("");
    try {
      await operation();
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      setErreur(messageDe(e));
      return false;
    }
  }

  async function relier() {
    if (choisi && (await executer(() => window.coeur.lierPatients(patientId, choisi.id, relation)))) {
      setChoisi(undefined);
      setRecherche("");
    }
  }

  return (
    <>
      {erreurLecture && <p role="alert">{erreurLecture}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {liens?.length === 0 && <p>Aucun lien avec une autre fiche.</p>}
      {liens && liens.length > 0 && (
        <ul>
          {liens.map((l) => (
            <li key={l.id}>
              <strong>{libelles[l.relation]}</strong> :{" "}
              <button className="lien" onClick={() => aller({ nom: "patient", id: l.autreId })}>
                {l.autreNom}
              </button>
              {l.autreArchive && " (archivé)"}{" "}
              <button
                className="lien"
                aria-label={`Retirer le lien avec ${l.autreNom}`}
                onClick={() => executer(() => window.coeur.supprimerLien(l.id))}
              >
                Retirer le lien
              </button>
            </li>
          ))}
        </ul>
      )}
      {ancienResponsable && (
        <p>
          <strong>Responsable légal</strong> (ancienne saisie, conservée) : {ancienResponsable}
        </p>
      )}
      <fieldset>
        <legend>Ajouter un lien</legend>
        <label>
          L'autre fiche est
          <select value={relation} onChange={(e) => setRelation(e.target.value as Relation)}>
            {Object.entries(libelles).map(([valeur, libelle]) => (
              <option key={valeur} value={valeur}>
                {libelle}
              </option>
            ))}
          </select>
        </label>
        {choisi ? (
          <p>
            Fiche choisie : <strong>{choisi.nom}</strong>{" "}
            <button className="lien" onClick={() => setChoisi(undefined)}>
              Changer
            </button>
          </p>
        ) : (
          <>
            <label>
              Rechercher la fiche
              <input
                type="search"
                placeholder="Nom ou prénom"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
              />
            </label>
            {texte && trouves?.length === 0 && <p>Aucun patient trouvé.</p>}
            {trouves && trouves.length > 0 && (
              <ul>
                {trouves.map((p) => (
                  <li key={p.id}>
                    <button className="lien" onClick={() => setChoisi({ id: p.id, nom: `${p.prenom} ${p.nom}` })}>
                      {p.prenom} {p.nom}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div className="actions">
          <button className="secondaire" disabled={!choisi} onClick={relier}>
            Ajouter le lien
          </button>
        </div>
      </fieldset>
    </>
  );
}
