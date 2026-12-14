import { useState } from "react";
import type { EtatAppareil, SyntheseAppareil } from "../coeur/types";
import { Badge, type EtatBadge } from "./Composants";
import { formaterJour, useDonnee } from "./outils";

const libelles: Record<EtatAppareil, string> = { non_examine: "Non examiné", ras: "RAS", a_noter: "À noter" };

function badge(l: { etat: EtatAppareil; alerte: boolean }): { etat: EtatBadge; libelle: string } {
  if (l.alerte) return { etat: "annulee", libelle: "Alerte" };
  return { etat: l.etat === "ras" ? "reglee" : l.etat === "a_noter" ? "attente" : "neutre", libelle: libelles[l.etat] };
}

function Historique({ patientId, appareilId }: { patientId: number; appareilId: number }) {
  const { donnee, erreur } = useDonnee(() => window.coeur.historiqueAppareil(patientId, appareilId), [patientId, appareilId]);
  if (erreur) return <p role="alert">{erreur}</p>;
  if (!donnee) return null;
  return (
    <ul className="historique-appareil">
      {donnee.map((p) => {
        const b = badge(p);
        return (
          <li key={p.seanceId}>
            <span>{formaterJour(p.date)}</span> <Badge etat={b.etat}>{b.libelle}</Badge>
            {p.note && ` ${p.note}`}
          </li>
        );
      })}
    </ul>
  );
}

/** Le dernier état de chaque appareil chez ce patient ; un clic sur un appareil déroule son historique. */
export function SyntheseBilan({ synthese, patientId }: { synthese: SyntheseAppareil[]; patientId: number }) {
  const [ouvert, setOuvert] = useState<number>();
  const examines = synthese.filter((l) => l.etat !== "non_examine");
  if (examines.length === 0) {
    return (
      <p className="discrete">
        Aucun appareil examiné pour l'instant. Le bilan se remplit dans une séance : on y repère, séance après séance, les
        appareils qui posent question.
      </p>
    );
  }
  return (
    <>
      <p className="discrete">
        Le dernier état connu de chaque appareil. Cliquez sur un appareil pour voir son évolution, séance par séance.
      </p>
      <ul className="synthese-bilan">
        {synthese.map((l) => {
          const b = badge(l);
          const peutOuvrir = l.seanceId !== null;
          return (
            <li key={l.appareilId} className={l.etat === "non_examine" ? "vide" : undefined}>
              {peutOuvrir ? (
                <button
                  className="lien"
                  aria-expanded={ouvert === l.appareilId}
                  onClick={() => setOuvert(ouvert === l.appareilId ? undefined : l.appareilId)}
                >
                  {l.appareil}
                </button>
              ) : (
                <span>{l.appareil}</span>
              )}
              <Badge etat={b.etat}>{b.libelle}</Badge>
              <span className="discrete">
                {l.date && `${formaterJour(l.date)}`}
                {l.note && ` · ${l.note}`}
              </span>
              {ouvert === l.appareilId && <Historique patientId={patientId} appareilId={l.appareilId} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}
