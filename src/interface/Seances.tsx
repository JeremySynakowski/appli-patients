import { useState, type FormEvent } from "react";
import type { SaisieSeance, Seance } from "../coeur/types";
import type { Aller } from "./App";
import { formaterJour, messageDe, useDonnee } from "./outils";
import { useSession } from "./Session";

/** Le jour d'aujourd'hui, au format attendu par un champ date. */
function aujourdhui(): string {
  return new Date().toLocaleDateString("sv-SE");
}

function FormulaireSeance({
  seance,
  enregistrer,
  annuler,
}: {
  seance?: Seance;
  enregistrer: (saisie: SaisieSeance) => Promise<void>;
  annuler: () => void;
}) {
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const saisie = Object.fromEntries(new FormData(evenement.currentTarget)) as unknown as SaisieSeance;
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

export function Seances({ patientId, aller }: { patientId: number; aller: Aller }) {
  const [version, setVersion] = useState(0);
  const { compte, estAdmin } = useSession();
  /** La séance en cours de saisie : "nouvelle", l'identifiant d'une séance, ou aucune. */
  const [saisie, setSaisie] = useState<"nouvelle" | number>();
  const [aSupprimer, setASupprimer] = useState<number>();
  const [erreurSuppression, setErreurSuppression] = useState("");
  const { donnee, erreur } = useDonnee(
    () =>
      Promise.all([
        window.coeur.listerSeances(patientId),
        estAdmin ? window.coeur.listerFactures(patientId) : [],
      ]),
    [patientId, version],
  );
  const [seances, factures] = donnee ?? [];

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

  return (
    <section className="seances">
      <div className="titre">
        <h2>Séances</h2>
        {saisie === undefined && (
          <button className="principal" onClick={() => setSaisie("nouvelle")}>
            Nouvelle séance
          </button>
        )}
      </div>
      {erreur && <p role="alert">{erreur}</p>}
      {erreurSuppression && <p role="alert">{erreurSuppression}</p>}
      {saisie === "nouvelle" && (
        <FormulaireSeance
          annuler={() => setSaisie(undefined)}
          enregistrer={async (s) => {
            await window.coeur.creerSeance(patientId, s);
            terminer();
          }}
        />
      )}
      {seances?.length === 0 && saisie === undefined && <p>Aucune séance pour le moment.</p>}
      {seances?.map((seance) => {
        // La facture en vigueur : ni un avoir, ni annulée par un avoir.
        const facture = factures?.find((f) => f.seanceId === seance.id && !f.annule && !f.annuleePar);
        const modifiable = estAdmin || seance.praticienId === compte.id;
        return saisie === seance.id ? (
          <FormulaireSeance
            key={seance.id}
            seance={seance}
            annuler={() => setSaisie(undefined)}
            enregistrer={async (s) => {
              await window.coeur.modifierSeance(seance.id, s);
              terminer();
            }}
          />
        ) : (
          <article className="carte" key={seance.id}>
            <h3>
              {formaterJour(seance.date)} · {seance.motif}
            </h3>
            {seance.praticienId !== compte.id && <p>Séance faite par {seance.praticienNom}</p>}
            {seance.compteRendu && <p className="texte-libre">{seance.compteRendu}</p>}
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
          </article>
        );
      })}
    </section>
  );
}
