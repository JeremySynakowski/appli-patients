import type { Seance } from "../coeur/types";
import { formaterJour } from "./outils";

const largeur = 640;
const hauteur = 200;
const marge = { haut: 12, droite: 16, bas: 28, gauche: 28 };

/** La douleur d'une séance à l'autre : une courbe « avant », une courbe « après ». */
export function CourbeEva({ seances }: { seances: Seance[] }) {
  // Dans l'ordre du temps ; une séance sans aucune mesure n'a pas de point.
  const mesurees = seances.filter((s) => s.evaAvant !== null || s.evaApres !== null).reverse();
  if (mesurees.length === 0) return null;

  const x = (i: number) =>
    marge.gauche + (mesurees.length === 1 ? 0.5 : i / (mesurees.length - 1)) * (largeur - marge.gauche - marge.droite);
  const y = (v: number) => marge.haut + (1 - v / 10) * (hauteur - marge.haut - marge.bas);

  const serie = (cle: "evaAvant" | "evaApres") =>
    mesurees.flatMap((s, i) => (s[cle] === null ? [] : [{ x: x(i), y: y(s[cle]!), valeur: s[cle]! }]));
  const series = [
    { cle: "evaAvant" as const, nom: "Avant", classe: "avant", points: serie("evaAvant") },
    { cle: "evaApres" as const, nom: "Après", classe: "apres", points: serie("evaApres") },
  ];
  const premiere = mesurees[0]!;
  const derniere = mesurees[mesurees.length - 1]!;
  const resume = `Douleur de ${formaterJour(premiere.date)} à ${formaterJour(derniere.date)} : ${mesurees
    .map((s) => `${formaterJour(s.date)}, avant ${s.evaAvant ?? "non noté"}, après ${s.evaApres ?? "non noté"}`)
    .join(" ; ")}.`;

  return (
    <section className="carte courbe-eva">
      <h3>Évolution de la douleur (EVA)</h3>
      <ul className="legende">
        {series.map((s) => (
          <li key={s.cle}>
            <span className={`trait ${s.classe}`} aria-hidden="true" /> {s.nom}
          </li>
        ))}
      </ul>
      <svg viewBox={`0 0 ${largeur} ${hauteur}`} role="img" aria-label={resume} className="courbe">
        {[0, 5, 10].map((v) => (
          <g key={v}>
            <line x1={marge.gauche} x2={largeur - marge.droite} y1={y(v)} y2={y(v)} className="repere" />
            <text x={marge.gauche - 6} y={y(v) + 4} textAnchor="end" className="axe">
              {v}
            </text>
          </g>
        ))}
        {series.map((s) => (
          <g key={s.cle} className={s.classe}>
            <polyline points={s.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" />
            {s.points.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r="4" />
            ))}
          </g>
        ))}
        <text x={marge.gauche} y={hauteur - 6} className="axe">
          {formaterJour(premiere.date)}
        </text>
        {mesurees.length > 1 && (
          <text x={largeur - marge.droite} y={hauteur - 6} textAnchor="end" className="axe">
            {formaterJour(derniere.date)}
          </text>
        )}
      </svg>
    </section>
  );
}
