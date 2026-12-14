import { useEffect, useState } from "react";
import logo from "../../assets/logo.webp";
import { Accueil } from "./Accueil";
import { AlerteSauvegarde } from "./AlerteSauvegarde";
import { Bordereau } from "./Bordereau";
import { Compta } from "./Compta";
import { Personnaliser } from "./Personnaliser";
import { Palette } from "./Palette";
import { PageCompteRendu } from "./PageCompteRendu";
import { PageStatistiques } from "./PageStatistiques";
import { Remises } from "./Remises";
import { Facturer } from "./Facturer";
import { Icone } from "./Icones";
import { FichePatient } from "./FichePatient";
import { FormulairePatient } from "./FormulairePatient";
import { ListeFactures } from "./ListeFactures";
import { ListePatients } from "./ListePatients";
import { ajouterRecent, MenuLateral } from "./MenuLateral";
import { Reglages } from "./Reglages";
import { useSession } from "./Session";
import { VerificationNumerotation } from "./VerificationNumerotation";
import { VueFacture } from "./VueFacture";

export type Page =
  | { nom: "accueil" }
  | { nom: "patients" }
  | { nom: "reglages" }
  /** `cible` : null pour la fiche patient, "appareils" pour la liste des appareils, sinon un type de séance ; `retour` : la page où « Terminer » ramène. */
  | { nom: "personnaliser"; cible: number | null | "appareils"; retour: Page }
  | { nom: "nouveauPatient" }
  | { nom: "patient"; id: number }
  | { nom: "modifierPatient"; id: number }
  | { nom: "factures" }
  | { nom: "compta" }
  | { nom: "statistiques" }
  | { nom: "remises" }
  | { nom: "compteRendu"; seanceId: number; patientId: number }
  | { nom: "remise"; id: number }
  | { nom: "facture"; id: number }
  | { nom: "facturer"; seanceId: number; patientId: number };

export type Aller = (page: Page) => void;

export function App() {
  const [page, aller] = useState<Page>({ nom: "accueil" });
  const [sauvegardes, setSauvegardes] = useState(0);
  /** La seule recherche de patient : saisie dans le menu, elle filtre aussi la liste des patients. */
  const [recherche, setRecherche] = useState("");
  /** Les derniers patients ouverts : propres à cette session, perdus à la déconnexion. */
  const [recents, setRecents] = useState<number[]>([]);
  const { compte, estAdmin, deconnecter } = useSession();
  const [palette, setPalette] = useState(false);
  const patientOuvert = page.nom === "patient" ? page.id : undefined;
  useEffect(() => {
    if (patientOuvert !== undefined) setRecents((r) => ajouterRecent(r, patientOuvert));
  }, [patientOuvert]);

  // Ctrl+K ouvre ou ferme la recherche, depuis n'importe quel écran.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((ouverte) => !ouverte);
      }
    };
    document.addEventListener("keydown", surTouche);
    return () => document.removeEventListener("keydown", surTouche);
  }, []);

  return (
    <div className="application">
      {palette && <Palette aller={aller} fermer={() => setPalette(false)} />}
      <header>
        <img src={logo} alt="Emmeline Noe, ostéopathe D.O" width={190} height={44} />
        <div className="session">
          <button
            className="discret loupe"
            aria-label="Rechercher partout (Ctrl + K)"
            title="Rechercher partout (Ctrl + K)"
            onClick={() => setPalette(true)}
          >
            <Icone nom="recherche" taille={20} />
          </button>
          <span className="compte-nom">{compte.nom}</span>
          <button className="discret" onClick={deconnecter}>
            <Icone nom="deconnexion" taille={18} />
            Se déconnecter
          </button>
        </div>
      </header>
      <MenuLateral page={page} aller={aller} recents={recents} recherche={recherche} setRecherche={setRecherche} />
      <main>
        {estAdmin && (
          <>
            <VerificationNumerotation cles={[page]} />
            <AlerteSauvegarde cles={[page, sauvegardes]} aller={aller} />
          </>
        )}
        <div className="contenu">
        {page.nom === "accueil" && <Accueil aller={aller} />}
        {page.nom === "reglages" && <Reglages aller={aller} apresSauvegarde={() => setSauvegardes((n) => n + 1)} />}
        {page.nom === "personnaliser" && estAdmin && (
          <Personnaliser key={String(page.cible)} cible={page.cible} retour={page.retour} aller={aller} />
        )}
        {page.nom === "patients" && <ListePatients aller={aller} recherche={recherche} effacer={() => setRecherche("")} />}
        {page.nom === "factures" && <ListeFactures aller={aller} />}
        {page.nom === "compta" && <Compta aller={aller} />}
        {page.nom === "statistiques" && <PageStatistiques />}
        {page.nom === "compteRendu" && (
          <PageCompteRendu key={page.seanceId} seanceId={page.seanceId} patientId={page.patientId} aller={aller} />
        )}
        {page.nom === "remises" && <Remises aller={aller} />}
        {page.nom === "remise" && <Bordereau key={page.id} id={page.id} aller={aller} />}
        {page.nom === "facture" && <VueFacture key={page.id} id={page.id} aller={aller} />}
        {page.nom === "facturer" && (
          <Facturer key={page.seanceId} seanceId={page.seanceId} patientId={page.patientId} aller={aller} />
        )}
        {page.nom === "nouveauPatient" && <FormulairePatient aller={aller} />}
        {page.nom === "patient" && <FichePatient key={page.id} id={page.id} aller={aller} />}
        {page.nom === "modifierPatient" && <FormulairePatient key={page.id} id={page.id} aller={aller} />}
        </div>
      </main>
    </div>
  );
}
