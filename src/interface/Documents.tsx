import { useState, type FormEvent } from "react";
import type { DocumentPatient } from "../coeur/types";
import { formaterInstant, formaterJour, messageDe, useDonnee } from "./outils";
import { useSession } from "./Session";

function formaterTaille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

/** Les PDF et images d'un patient. L'interface ne touche aucun fichier : tout passe par le cœur. */
export function Documents({ patientId }: { patientId: number }) {
  const { compte, estAdmin } = useSession();
  const [version, setVersion] = useState(0);
  const [seanceId, setSeanceId] = useState("");
  const [aRenommer, setARenommer] = useState<number>();
  const [aRetirer, setARetirer] = useState<number>();
  const [erreur, setErreur] = useState("");
  const { donnee, erreur: erreurLecture } = useDonnee(
    () => Promise.all([window.coeur.listerDocuments(patientId), window.coeur.listerSeances(patientId)]),
    [patientId, version],
  );
  const [documents, seances = []] = donnee ?? [];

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

  const joindre = () =>
    executer(async () => {
      const chemin = await window.systeme.choisirDocument();
      if (chemin) await window.coeur.joindreDocument(patientId, chemin, seanceId ? Number(seanceId) : null);
    });

  const seanceDe = (document: DocumentPatient) => seances.find((s) => s.id === document.seanceId);

  return (
    <>
      <p>PDF et images (10 Mo au plus chacun), conservés dans les données de l'application et dans les sauvegardes.</p>
      {erreurLecture && <p role="alert">{erreurLecture}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {documents?.length === 0 && <p>Aucun document pour le moment.</p>}
      {documents && documents.length > 0 && (
        <table>
          <thead>
            <tr>
              <th scope="col">Document</th>
              <th scope="col">Séance</th>
              <th scope="col">Ajouté</th>
              <th scope="col">
                <span className="invisible">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {documents.map((d) => {
              const seance = seanceDe(d);
              const modifiable = estAdmin || d.praticienId === compte.id;
              return (
                <tr key={d.id}>
                  <td>
                    {aRenommer === d.id ? (
                      <form
                        onSubmit={async (evenement: FormEvent<HTMLFormElement>) => {
                          evenement.preventDefault();
                          const nom = String(new FormData(evenement.currentTarget).get("nom"));
                          if (await executer(() => window.coeur.renommerDocument(d.id, nom))) setARenommer(undefined);
                        }}
                      >
                        <input name="nom" aria-label="Nouveau nom" required autoFocus defaultValue={d.nom} />
                        <button className="principal" type="submit">
                          Renommer
                        </button>
                        <button className="secondaire" type="button" onClick={() => setARenommer(undefined)}>
                          Annuler
                        </button>
                      </form>
                    ) : (
                      <>
                        {d.nom} <small>({formaterTaille(d.taille)})</small>
                      </>
                    )}
                  </td>
                  <td>{seance ? formaterJour(seance.date) : "—"}</td>
                  <td>
                    {formaterInstant(d.ajouteLe)} · {d.praticienNom}
                  </td>
                  <td>
                    {aRetirer === d.id ? (
                      <span className="actions" role="alert">
                        Retirer définitivement ce document ?
                        <button
                          className="principal"
                          onClick={async () => {
                            if (await executer(() => window.coeur.retirerDocument(d.id))) setARetirer(undefined);
                          }}
                        >
                          Oui, retirer
                        </button>
                        <button className="secondaire" onClick={() => setARetirer(undefined)}>
                          Non
                        </button>
                      </span>
                    ) : (
                      <span className="actions">
                        <button className="lien" onClick={() => executer(() => window.systeme.ouvrirDocument(d.id))}>
                          Ouvrir
                        </button>
                        {modifiable && (
                          <>
                            <button className="lien" onClick={() => setARenommer(d.id)}>
                              Renommer
                            </button>
                            <button className="lien" onClick={() => setARetirer(d.id)}>
                              Retirer
                            </button>
                          </>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="actions">
        <label>
          Rattacher à
          <select value={seanceId} onChange={(e) => setSeanceId(e.target.value)}>
            <option value="">Le patient</option>
            {seances.map((s) => (
              <option key={s.id} value={s.id}>
                Séance du {formaterJour(s.date)} · {s.motif}
              </option>
            ))}
          </select>
        </label>
        <button className="secondaire" onClick={joindre}>
          Joindre un document…
        </button>
      </div>
    </>
  );
}
