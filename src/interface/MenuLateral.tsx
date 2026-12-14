import type { Aller, Page } from "./App";
import { Icone, type NomIcone } from "./Icones";
import { useDonnee } from "./outils";
import { useSession } from "./Session";

const rubriques = [
  { nom: "accueil", libelle: "Accueil", icone: "accueil" },
  { nom: "nouveauPatient", libelle: "Nouveau patient", icone: "nouveauPatient" },
  { nom: "patients", libelle: "Patients", icone: "patients" },
  { nom: "factures", libelle: "Factures", icone: "factures", reservee: true },
  { nom: "compta", libelle: "Comptabilité", icone: "compta", reservee: true },
  { nom: "statistiques", libelle: "Statistiques", icone: "statistiques" },
  { nom: "reglages", libelle: "Configuration", icone: "configuration", reservee: true },
] as const satisfies ReadonlyArray<{ nom: string; libelle: string; icone: NomIcone; reservee?: true }>;

type Rubrique = (typeof rubriques)[number]["nom"];

/** La rubrique du menu à laquelle appartient la page affichée. */
function rubriqueDe(page: Page, estAdmin: boolean): Rubrique {
  switch (page.nom) {
    case "accueil":
    case "compta":
    case "statistiques":
    case "reglages":
    case "nouveauPatient":
      return page.nom;
    case "remises":
    case "remise":
      return "compta";
    case "factures":
    case "facture":
    case "facturer":
      // Un remplaçant n'a pas la rubrique « Factures » : il reste dans les patients.
      return estAdmin ? "factures" : "patients";
    default:
      return "patients";
  }
}

export const nombreDeRecents = 5;

/** Les derniers patients ouverts, le plus récent d'abord, sans doublon. */
export function ajouterRecent(recents: number[], id: number): number[] {
  return [id, ...recents.filter((r) => r !== id)].slice(0, nombreDeRecents);
}

function nomComplet(p: { prenom: string; nom: string }) {
  return `${p.prenom} ${p.nom}`;
}

/** Navigation fixe : recherche, patients récents, rubriques. Une fiche à la fois, pas d'onglets. */
export function MenuLateral({
  page,
  aller,
  recents,
  recherche,
  setRecherche,
}: {
  page: Page;
  aller: Aller;
  recents: number[];
  recherche: string;
  setRecherche: (texte: string) => void;
}) {
  const { estAdmin } = useSession();
  const texte = recherche.trim();

  const { donnee: nombre } = useDonnee(async () => (await window.coeur.listerPatients()).length, [page]);
  const { donnee: trouves } = useDonnee(
    async () => (texte ? (await window.coeur.listerPatients(texte)).slice(0, 8) : []),
    [texte],
  );
  // Un patient supprimé depuis n'a plus de fiche : il disparaît de la liste.
  const { donnee: derniers } = useDonnee(
    async () =>
      (await Promise.all(recents.map((id) => window.coeur.lirePatient(id).catch(() => null)))).filter(
        (p) => p !== null,
      ),
    [recents.join(","), page],
  );

  function ouvrir(id: number) {
    setRecherche("");
    aller({ nom: "patient", id });
  }

  const rubrique = rubriqueDe(page, estAdmin);
  // Sur la liste des patients, les résultats s'affichent dans la page : pas de doublon dans le menu.
  const liste = texte ? (page.nom === "patients" ? [] : trouves) : derniers;

  return (
    <nav aria-label="Menu principal">
      <div className="menu-recherche">
        <Icone nom="recherche" taille={16} />
        <input
          type="search"
          aria-label="Rechercher un patient"
          aria-keyshortcuts="Control+K"
          title="Ctrl + K : rechercher partout (patients, factures, actions)"
          placeholder="Rechercher un patient"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          onKeyDown={(e) => {
            // Un seul résultat : sa fiche. Plusieurs : la liste des patients, déjà filtrée.
            if (e.key === "Enter" && texte) {
              if (trouves?.length === 1) ouvrir(trouves[0]!.id);
              else aller({ nom: "patients" });
            }
            if (e.key === "Escape") setRecherche("");
          }}
        />
        {liste && (liste.length > 0 || (texte && page.nom !== "patients")) && (
          <>
            <p className="menu-titre">{texte ? "Résultats" : "Patients récents"}</p>
            <ul>
              {liste.map((p) => (
                <li key={p.id}>
                  <button onClick={() => ouvrir(p.id)}>{nomComplet(p)}</button>
                </li>
              ))}
              {texte && liste.length === 0 && <li className="menu-vide">Aucun patient trouvé.</li>}
            </ul>
          </>
        )}
      </div>
      <ul>
        {rubriques
          .filter((r) => estAdmin || !("reservee" in r))
          .map(({ nom, libelle, icone }) => (
            <li key={nom}>
              <button aria-current={rubrique === nom ? "page" : undefined} onClick={() => aller({ nom })}>
                <Icone nom={icone} />
                <span className="menu-libelle">{libelle}</span>
                {nom === "patients" && nombre !== undefined && <small>({nombre})</small>}
              </button>
            </li>
          ))}
      </ul>
    </nav>
  );
}
