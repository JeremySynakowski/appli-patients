import { useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type { SaisieSeance, Seance, TypeSeance } from "../coeur/types";
import type { Aller } from "./App";
import { aujourdhui, formaterJour, messageDe, useDonnee } from "./outils";
import { useSession } from "./Session";

function FormulaireSeance({
  seance,
  types,
  enregistrer,
  annuler,
}: {
  seance?: Seance;
  types: TypeSeance[];
  enregistrer: (saisie: SaisieSeance) => Promise<void>;
  annuler: () => void;
}) {
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const valeurs = Object.fromEntries(new FormData(evenement.currentTarget)) as Record<string, string>;
    const saisie = { ...valeurs, typeId: valeurs.typeId ? Number(valeurs.typeId) : null } as unknown as SaisieSeance;
    setEnCours(true);
    try {
      await enregistrer(saisie);
    } catch (e) {
      setErreur(messageDe(e));
      setEnCours(false);
    }
  }

  return (
    <form onSubmit={envoyer} onChange={() => setErreur("")}>
      <fieldset>
        <legend>{seance ? "Modifier la séance" : "Nouvelle séance"}</legend>
        <label>
          Date *
          <input name="date" type="date" required defaultValue={seance?.date ?? aujourdhui()} />
        </label>
        <label>
          Type de consultation
          <select name="typeId" defaultValue={seance?.typeId ?? ""}>
            <option value="">Sans type</option>
            {types
              .filter((t) => t.actif || t.id === seance?.typeId)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nom}
                </option>
              ))}
          </select>
        </label>
        <label className="large">
          Motif *
          <input name="motif" required autoFocus defaultValue={seance?.motif ?? ""} />
        </label>
        <label className="large">
          Compte rendu
          <textarea name="compteRendu" rows={8} defaultValue={seance?.compteRendu ?? ""} />
        </label>
        {erreur && <p role="alert">{erreur}</p>}
        <div className="actions large">
          <button className="principal" type="submit" disabled={enCours}>
            Enregistrer la séance
          </button>
          <button className="secondaire" type="button" onClick={annuler}>
            Annuler
          </button>
        </div>
      </fieldset>
    </form>
  );
}

/** La séance en cours de saisie : "nouvelle", l'identifiant d'une séance, ou aucune. */
export type Saisie = "nouvelle" | number | undefined;

/** Les séances par année, dans l'ordre reçu : la plus récente d'abord. */
function parAnnee(seances: Seance[]): Array<[string, Seance[]]> {
  const annees = new Map<string, Seance[]>();
  for (const seance of seances) {
    const annee = seance.date.slice(0, 4);
    annees.set(annee, [...(annees.get(annee) ?? []), seance]);
  }
  return [...annees];
}

interface Props {
  patientId: number;
  aller: Aller;
  saisie: Saisie;
  setSaisie: Dispatch<SetStateAction<Saisie>>;
}

export function Seances({ patientId, aller, saisie, setSaisie }: Props) {
  const [version, setVersion] = useState(0);
  const { compte, estAdmin } = useSession();
  const [aSupprimer, setASupprimer] = useState<number>();
  const [erreurSuppression, setErreurSuppression] = useState("");
  const { donnee, erreur } = useDonnee(
    () =>
      Promise.all([
        window.coeur.listerSeances(patientId),
        estAdmin ? window.coeur.listerFactures(patientId) : [],
        window.coeur.listerTypesSeance(),
      ]),
    [patientId, version],
  );
  const [seances, factures, types = []] = donnee ?? [];

  function terminer() {
    setSaisie(undefined);
    setVersion((v) => v + 1);
  }

  function demanderSuppression(id: number | undefined) {
    setErreurSuppression("");
    setASupprimer(id);
  }

  async function supprimer(id: number) {
    setErreurSuppression("");
    try {
      await window.coeur.supprimerSeance(id);
      setASupprimer(undefined);
      // Recharger sans fermer une saisie en cours sur une autre séance.
      setSaisie((courante) => (courante === id ? undefined : courante));
      setVersion((v) => v + 1);
    } catch (e) {
      setErreurSuppression(messageDe(e));
    }
  }

  function ligne(seance: Seance) {
    // La facture en vigueur : ni un avoir, ni annulée par un avoir.
    const facture = factures?.find((f) => f.seanceId === seance.id && !f.annule && !f.annuleePar);
    const modifiable = estAdmin || seance.praticienId === compte.id;
    if (saisie === seance.id) {
      return (
        <FormulaireSeance
          key={seance.id}
          seance={seance}
          types={types}
          annuler={() => setSaisie(undefined)}
          enregistrer={async (s) => {
            await window.coeur.modifierSeance(seance.id, s);
            terminer();
          }}
        />
      );
    }
    return (
      <details className="seance" key={seance.id}>
        <summary>
          {[formaterJour(seance.date), seance.typeNom, seance.motif].filter(Boolean).join(" · ")}
        </summary>
        {seance.praticienId !== compte.id && <p>Séance faite par {seance.praticienNom}</p>}
        <p className="texte-libre">{seance.compteRendu || "Pas de compte rendu."}</p>
        {aSupprimer === seance.id ? (
          <div className="actions" role="alert">
            <span>Supprimer définitivement cette séance ?</span>
            <button className="principal" onClick={() => supprimer(seance.id)}>
              Oui, supprimer
            </button>
            <button className="secondaire" onClick={() => demanderSuppression(undefined)}>
              Non
            </button>
          </div>
        ) : (
          // Une seule saisie à la fois, pour ne pas perdre un compte rendu en cours.
          saisie === undefined &&
          modifiable && (
            <div className="actions">
              {!estAdmin ? null : facture ? (
                <button className="lien" onClick={() => aller({ nom: "facture", id: facture.id })}>
                  Facture {facture.numero}
                </button>
              ) : (
                <button
                  className="secondaire"
                  onClick={() => aller({ nom: "facturer", seanceId: seance.id, patientId })}
                >
                  Facturer
                </button>
              )}
              <button className="lien" onClick={() => setSaisie(seance.id)}>
                Modifier
              </button>
              {!facture && (
                <button className="lien" onClick={() => demanderSuppression(seance.id)}>
                  Supprimer
                </button>
              )}
            </div>
          )
        )}
      </details>
    );
  }

  return (
    <section className="seances">
      <h2>Séances</h2>
      {erreur && <p role="alert">{erreur}</p>}
      {erreurSuppression && <p role="alert">{erreurSuppression}</p>}
      {/* Attendre les types : le choix ne doit pas changer sous la saisie. */}
      {saisie === "nouvelle" && donnee && (
        <FormulaireSeance
          types={types}
          annuler={() => setSaisie(undefined)}
          enregistrer={async (s) => {
            await window.coeur.creerSeance(patientId, s);
            terminer();
          }}
        />
      )}
      {seances?.length === 0 && saisie === undefined && <p>Aucune séance pour le moment.</p>}
      {parAnnee(seances ?? []).map(([annee, deLAnnee]) => (
        <details className="carte annee" key={annee} open={annee === aujourdhui().slice(0, 4)}>
          <summary>
            <h3>
              {annee} · {deLAnnee.length} séance{deLAnnee.length > 1 ? "s" : ""}
            </h3>
          </summary>
          {deLAnnee.map(ligne)}
        </details>
      ))}
    </section>
  );
}
