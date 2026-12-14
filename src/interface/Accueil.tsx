import type { Aller } from "./App";
import { Frequentation } from "./Frequentation";
import { formaterInstant, useDonnee } from "./outils";

export function Accueil({ aller }: { aller: Aller }) {
  const { donnee, erreur } = useDonnee(
    () => Promise.all([window.coeur.accueil(), window.coeur.listerPatients()]),
    [],
  );

  return (
    <>
      <h1>Bienvenue</h1>
      {erreur && <p role="alert">{erreur}</p>}
      {donnee && (
        <section className="encadre">
          <p>
            {donnee[1].length === 0
              ? "Aucun dossier patient pour le moment."
              : `Dossiers patients : ${donnee[1].length}.`}
          </p>
          <p>Application en service depuis le {formaterInstant(donnee[0].miseEnService)}.</p>
          <p>
            <button className="principal" onClick={() => aller({ nom: "patients" })}>
              Voir les patients
            </button>
          </p>
        </section>
      )}
      <Frequentation />
    </>
  );
}
