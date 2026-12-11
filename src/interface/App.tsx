import { useState } from "react";
import logo from "../../assets/logo.webp";
import { Accueil } from "./Accueil";
import { AlerteSauvegarde } from "./AlerteSauvegarde";
import { FichePatient } from "./FichePatient";
import { FormulairePatient } from "./FormulairePatient";
import { ListePatients } from "./ListePatients";
import { Reglages } from "./Reglages";

export type Page =
  | { nom: "accueil" }
  | { nom: "patients" }
  | { nom: "reglages" }
  | { nom: "nouveauPatient" }
  | { nom: "patient"; id: number }
  | { nom: "modifierPatient"; id: number };

export type Aller = (page: Page) => void;

const rubriques = [
  { nom: "accueil", libelle: "Accueil" },
  { nom: "patients", libelle: "Patients" },
  { nom: "reglages", libelle: "Réglages" },
] as const;

const rubriquesAVenir = ["Factures"];

export function App() {
  const [page, aller] = useState<Page>({ nom: "accueil" });
  const [sauvegardes, setSauvegardes] = useState(0);
  const rubrique = page.nom === "accueil" || page.nom === "reglages" ? page.nom : "patients";

  return (
    <div className="application">
      <header>
        <img src={logo} alt="Emmeline Noe, ostéopathe D.O" width={284} height={66} />
      </header>
      <nav aria-label="Menu principal">
        <ul>
          {rubriques.map(({ nom, libelle }) => (
            <li key={nom}>
              <button aria-current={rubrique === nom ? "page" : undefined} onClick={() => aller({ nom })}>
                {libelle}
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
        <AlerteSauvegarde cles={[page, sauvegardes]} aller={aller} />
        {page.nom === "accueil" && <Accueil aller={aller} />}
        {page.nom === "reglages" && <Reglages apresSauvegarde={() => setSauvegardes((n) => n + 1)} />}
        {page.nom === "patients" && <ListePatients aller={aller} />}
        {page.nom === "nouveauPatient" && <FormulairePatient aller={aller} />}
        {page.nom === "patient" && <FichePatient key={page.id} id={page.id} aller={aller} />}
        {page.nom === "modifierPatient" && <FormulairePatient key={page.id} id={page.id} aller={aller} />}
      </main>
    </div>
  );
}
