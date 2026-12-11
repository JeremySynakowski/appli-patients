import { useState } from "react";
import logo from "../../assets/logo.webp";
import { Accueil } from "./Accueil";
import { FichePatient } from "./FichePatient";
import { FormulairePatient } from "./FormulairePatient";
import { ListePatients } from "./ListePatients";

export type Page =
  | { nom: "accueil" }
  | { nom: "patients" }
  | { nom: "nouveauPatient" }
  | { nom: "patient"; id: number }
  | { nom: "modifierPatient"; id: number };

export type Aller = (page: Page) => void;

const rubriquesAVenir = ["Factures", "Réglages"];

export function App() {
  const [page, aller] = useState<Page>({ nom: "accueil" });
  const rubrique = page.nom === "accueil" ? "accueil" : "patients";

  return (
    <div className="application">
      <header>
        <img src={logo} alt="Emmeline Noe, ostéopathe D.O" width={284} height={66} />
      </header>
      <nav aria-label="Menu principal">
        <ul>
          {(["accueil", "patients"] as const).map((nom) => (
            <li key={nom}>
              <button aria-current={rubrique === nom ? "page" : undefined} onClick={() => aller({ nom })}>
                {nom === "accueil" ? "Accueil" : "Patients"}
              </button>
            </li>
          ))}
          {rubriquesAVenir.map((nom) => (
            <li key={nom}>
              <span aria-disabled="true">
                {nom} <small>bientôt</small>
              </span>
            </li>
          ))}
        </ul>
      </nav>
      <main>
        {page.nom === "accueil" && <Accueil aller={aller} />}
        {page.nom === "patients" && <ListePatients aller={aller} />}
        {page.nom === "nouveauPatient" && <FormulairePatient aller={aller} />}
        {page.nom === "patient" && <FichePatient key={page.id} id={page.id} aller={aller} />}
        {page.nom === "modifierPatient" && <FormulairePatient key={page.id} id={page.id} aller={aller} />}
      </main>
    </div>
  );
}
