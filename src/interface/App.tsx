import { useState } from "react";
import logo from "../../assets/logo.webp";
import { Accueil } from "./Accueil";
import { AlerteSauvegarde } from "./AlerteSauvegarde";
import { Facturer } from "./Facturer";
import { FichePatient } from "./FichePatient";
import { FormulairePatient } from "./FormulairePatient";
import { ListeFactures } from "./ListeFactures";
import { ListePatients } from "./ListePatients";
import { Reglages } from "./Reglages";
import { VerificationNumerotation } from "./VerificationNumerotation";
import { VueFacture } from "./VueFacture";

export type Page =
  | { nom: "accueil" }
  | { nom: "patients" }
  | { nom: "reglages" }
  | { nom: "nouveauPatient" }
  | { nom: "patient"; id: number }
  | { nom: "modifierPatient"; id: number }
  | { nom: "factures" }
  | { nom: "facture"; id: number }
  | { nom: "facturer"; seanceId: number; patientId: number };

export type Aller = (page: Page) => void;

const rubriques = [
  { nom: "accueil", libelle: "Accueil" },
  { nom: "patients", libelle: "Patients" },
  { nom: "factures", libelle: "Factures" },
  { nom: "reglages", libelle: "Réglages" },
] as const;

export function App() {
  const [page, aller] = useState<Page>({ nom: "accueil" });
  const [sauvegardes, setSauvegardes] = useState(0);
  const rubrique =
    page.nom === "accueil" || page.nom === "reglages"
      ? page.nom
      : ["factures", "facture", "facturer"].includes(page.nom)
        ? "factures"
        : "patients";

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
        </ul>
      </nav>
      <main>
        <VerificationNumerotation cles={[page]} />
        <AlerteSauvegarde cles={[page, sauvegardes]} aller={aller} />
        {page.nom === "accueil" && <Accueil aller={aller} />}
        {page.nom === "reglages" && <Reglages apresSauvegarde={() => setSauvegardes((n) => n + 1)} />}
        {page.nom === "patients" && <ListePatients aller={aller} />}
        {page.nom === "factures" && <ListeFactures aller={aller} />}
        {page.nom === "facture" && <VueFacture key={page.id} id={page.id} aller={aller} />}
        {page.nom === "facturer" && (
          <Facturer key={page.seanceId} seanceId={page.seanceId} patientId={page.patientId} aller={aller} />
        )}
        {page.nom === "nouveauPatient" && <FormulairePatient aller={aller} />}
        {page.nom === "patient" && <FichePatient key={page.id} id={page.id} aller={aller} />}
        {page.nom === "modifierPatient" && <FormulairePatient key={page.id} id={page.id} aller={aller} />}
      </main>
    </div>
  );
}
