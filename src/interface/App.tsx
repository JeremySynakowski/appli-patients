import { useEffect, useState } from "react";
import type { Accueil } from "../coeur/types";
import logo from "../../assets/logo.webp";

const rubriquesAVenir = ["Patients", "Factures", "Réglages"];

const dateLongue = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

export function App() {
  const [accueil, setAccueil] = useState<Accueil>();
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    window.coeur.accueil().then(setAccueil, () => setErreur(true));
  }, []);

  return (
    <div className="application">
      <header>
        <img src={logo} alt="Emmeline Noe, ostéopathe D.O" width={284} height={66} />
      </header>
      <nav aria-label="Menu principal">
        <ul>
          <li>
            <a href="#" aria-current="page">
              Accueil
            </a>
          </li>
          {rubriquesAVenir.map((rubrique) => (
            <li key={rubrique}>
              <span aria-disabled="true">
                {rubrique} <small>bientôt</small>
              </span>
            </li>
          ))}
        </ul>
      </nav>
      <main>
        <h1>Bienvenue</h1>
        {erreur && <p role="alert">Les données n'ont pas pu être lues.</p>}
        {accueil && (
          <section className="encadre">
            <p>Aucun dossier à afficher pour le moment.</p>
            <p>Application en service depuis le {dateLongue.format(new Date(accueil.miseEnService))}.</p>
          </section>
        )}
      </main>
    </div>
  );
}
