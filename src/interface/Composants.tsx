import { useCallback, useEffect, useRef, type ReactNode } from "react";

/** L'état d'une facture, affiché de la même façon partout. */
export type EtatBadge = "attente" | "reglee" | "annulee" | "neutre";

export function Badge({ etat = "neutre", children }: { etat?: EtatBadge; children: ReactNode }) {
  return <span className={`badge ${etat}`}>{children}</span>;
}

/** Un chiffre clé : une valeur en grand, son libellé, et une précision facultative. */
export function Tuile({ valeur, libelle, precision }: { valeur: ReactNode; libelle: string; precision?: string }) {
  return (
    <div className="tuile">
      <p className="tuile-libelle">{libelle}</p>
      <p className="tuile-valeur">{valeur}</p>
      {precision && <p className="tuile-precision">{precision}</p>}
    </div>
  );
}

export function Tuiles({ children }: { children: ReactNode }) {
  return <div className="tuiles">{children}</div>;
}

/** Ce que l'on voit quand une liste est vide, avec la suite possible. */
export function EtatVide({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="etat-vide" role="status">
      <p>{children}</p>
      {action}
    </div>
  );
}

/**
 * Un panneau qui glisse à droite sans quitter la page : on garde la fiche sous les yeux
 * en saisissant. Fermer avec « × » ou Échap demande confirmation si quelque chose a été saisi.
 */
export function Panneau({
  titre,
  fermer,
  children,
}: {
  titre: string;
  fermer: () => void;
  children: (demanderFermeture: () => void) => ReactNode;
}) {
  const modifie = useRef(false);
  const fermerRef = useRef(fermer);
  fermerRef.current = fermer;

  const demanderFermeture = useCallback(() => {
    if (modifie.current && !window.confirm("Abandonner la saisie en cours ? Ce qui a été saisi sera perdu.")) return;
    fermerRef.current();
  }, []);

  useEffect(() => {
    const precedent = document.activeElement as HTMLElement | null;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") demanderFermeture();
    };
    document.addEventListener("keydown", surTouche);
    return () => {
      document.removeEventListener("keydown", surTouche);
      // Rendre le focus à ce qui avait ouvert le panneau.
      precedent?.focus?.();
    };
  }, [demanderFermeture]);

  return (
    <div className="panneau-fond">
      <aside
        className="panneau"
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        onInputCapture={() => {
          modifie.current = true;
        }}
      >
        <header className="panneau-entete">
          <h2>{titre}</h2>
          <button className="discret" type="button" aria-label="Fermer" onClick={demanderFermeture}>
            ×
          </button>
        </header>
        <div className="panneau-corps">{children(demanderFermeture)}</div>
      </aside>
    </div>
  );
}

/** Les onglets d'une page : un seul panneau visible à la fois, au clavier comme à la souris. */
export function Onglets<T extends string>({
  onglets,
  actif,
  choisir,
}: {
  onglets: Array<{ id: T; libelle: string }>;
  actif: T;
  choisir: (id: T) => void;
}) {
  function surTouche(e: React.KeyboardEvent, rang: number) {
    const pas = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!pas) return;
    const suivant = onglets[(rang + pas + onglets.length) % onglets.length]!;
    choisir(suivant.id);
    document.getElementById(`onglet-${suivant.id}`)?.focus();
  }
  return (
    <div className="onglets" role="tablist">
      {onglets.map((o, rang) => (
        <button
          key={o.id}
          id={`onglet-${o.id}`}
          role="tab"
          aria-selected={o.id === actif}
          aria-controls={`panneau-${o.id}`}
          tabIndex={o.id === actif ? 0 : -1}
          onClick={() => choisir(o.id)}
          onKeyDown={(e) => surTouche(e, rang)}
        >
          {o.libelle}
        </button>
      ))}
    </div>
  );
}
