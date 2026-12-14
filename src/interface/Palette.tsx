import { useEffect, useRef, useState } from "react";
import type { Aller } from "./App";
import { Icone } from "./Icones";
import { formaterJour, formaterMontant, useDonnee } from "./outils";
import { useSession } from "./Session";

interface Resultat {
  id: string;
  groupe: "Actions" | "Patients" | "Factures";
  libelle: string;
  detail?: string;
  ouvrir: () => void;
}

const sansAccent = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * La recherche au clavier (Ctrl+K), depuis n'importe quel écran : un patient, une facture (titulaire) ou une
 * action. Les flèches choisissent, Entrée ouvre, Échap ferme.
 */
export function Palette({ aller, fermer }: { aller: Aller; fermer: () => void }) {
  const { estAdmin } = useSession();
  const [texte, setTexte] = useState("");
  const [actif, setActif] = useState(0);
  const champ = useRef<HTMLInputElement>(null);
  const cherche = texte.trim();

  const { donnee: patients = [] } = useDonnee(
    async () => (cherche ? (await window.coeur.listerPatients(cherche)).slice(0, 6) : []),
    [cherche],
  );
  const { donnee: factures = [] } = useDonnee(
    async () =>
      estAdmin && cherche ? (await window.coeur.rechercherFactures({ texte: cherche, parPage: 5 })).factures : [],
    [cherche, estAdmin],
  );

  const aliste: Array<[string, () => void]> = [
    ["Accueil", () => aller({ nom: "accueil" })],
    ["Nouveau patient", () => aller({ nom: "nouveauPatient" })],
    ["Liste des patients", () => aller({ nom: "patients" })],
    ["Statistiques", () => aller({ nom: "statistiques" })],
    ...(estAdmin
      ? ([
          ["Factures", () => aller({ nom: "factures" })],
          ["Comptabilité", () => aller({ nom: "compta" })],
          ["Remises en banque", () => aller({ nom: "remises" })],
          ["Configuration", () => aller({ nom: "reglages" })],
          [
            "Personnaliser la fiche patient",
            () => aller({ nom: "personnaliser", cible: null, retour: { nom: "accueil" } }),
          ],
          [
            "Personnaliser les antécédents par appareil",
            () => aller({ nom: "personnaliser", cible: "appareils", retour: { nom: "accueil" } }),
          ],
        ] as Array<[string, () => void]>)
      : []),
  ];
  const actions: Resultat[] = aliste
    .filter(([libelle]) => !cherche || sansAccent(libelle).includes(sansAccent(cherche)))
    .map(([libelle, ouvrir]) => ({ id: `action-${libelle}`, groupe: "Actions", libelle, ouvrir }));

  const resultats: Resultat[] = [
    ...patients.map((p): Resultat => ({
      id: `patient-${p.id}`,
      groupe: "Patients",
      libelle: `${p.prenom} ${p.nom}`,
      ouvrir: () => aller({ nom: "patient", id: p.id }),
    })),
    ...factures.map((f): Resultat => ({
      id: `facture-${f.id}`,
      groupe: "Factures",
      libelle: `${f.numero} · ${f.destinataire.nom}`,
      detail: `${formaterJour(f.dateEmission)} · ${formaterMontant(f.montantCentimes)}`,
      ouvrir: () => aller({ nom: "facture", id: f.id }),
    })),
    ...actions,
  ];
  const courant = Math.min(actif, Math.max(0, resultats.length - 1));

  useEffect(() => {
    const precedent = document.activeElement as HTMLElement | null;
    champ.current?.focus();
    return () => precedent?.focus?.();
  }, []);

  useEffect(() => {
    // En phase de capture : Échap ferme la recherche, pas le panneau qui serait ouvert dessous.
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        fermer();
      }
    };
    document.addEventListener("keydown", surTouche, true);
    return () => document.removeEventListener("keydown", surTouche, true);
  }, [fermer]);

  function ouvrir(r?: Resultat) {
    if (!r) return;
    fermer();
    r.ouvrir();
  }

  return (
    <div className="palette-fond" onMouseDown={(e) => e.target === e.currentTarget && fermer()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Recherche">
        <div className="palette-champ">
          <Icone nom="recherche" taille={18} />
          <input
            ref={champ}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-liste"
            aria-activedescendant={resultats[courant]?.id}
            aria-label="Rechercher un patient, une facture ou une action"
            placeholder="Rechercher un patient, une facture ou une action…"
            value={texte}
            onChange={(e) => {
              setTexte(e.target.value);
              setActif(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const pas = e.key === "ArrowDown" ? 1 : -1;
                setActif((courant + pas + resultats.length) % Math.max(1, resultats.length));
              }
              if (e.key === "Enter") ouvrir(resultats[courant]);
            }}
          />
        </div>
        <ul id="palette-liste" role="listbox">
          {resultats.length === 0 && <li className="palette-vide">Aucun résultat.</li>}
          {resultats.map((r, rang) => (
            <li key={r.id} role="presentation">
              {(rang === 0 || resultats[rang - 1]!.groupe !== r.groupe) && <p className="palette-groupe">{r.groupe}</p>}
              <div
                id={r.id}
                role="option"
                aria-selected={rang === courant}
                className={rang === courant ? "choisi" : undefined}
                onMouseMove={() => setActif(rang)}
                onClick={() => ouvrir(r)}
              >
                <span>{r.libelle}</span>
                {r.detail && <span className="discrete">{r.detail}</span>}
              </div>
            </li>
          ))}
        </ul>
        <p className="palette-aide discrete">↑ ↓ pour choisir · Entrée pour ouvrir · Échap pour fermer</p>
      </div>
    </div>
  );
}
