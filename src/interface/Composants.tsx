import type { ReactNode } from "react";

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
