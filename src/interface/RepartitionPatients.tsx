import type { RepartitionPatients as Repartition } from "../coeur/types";
import { useDonnee } from "./outils";

/** Les couleurs de l'application : vert pour les femmes, ocre pour les hommes, gris pour l'indéterminé. */
const series = [
  { cle: "femmes", libelle: "Femme(s)", couleur: "#27492e" },
  { cle: "hommes", libelle: "Homme(s)", couleur: "#bc7a04" },
  { cle: "indetermine", libelle: "Sexe indéterminé", couleur: "#b9a99d" },
] as const;

/** Un haut de graduation « rond » au-dessus du maximum, avec quatre repères. */
function graduation(maximum: number) {
  const pas = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((p) => p * 4 >= maximum) ?? 10000;
  return Array.from({ length: 5 }, (_, i) => i * pas);
}

function Graphique({ r }: { r: Repartition }) {
  const [l, h, g, b, d, haut] = [960, 300, 44, 34, 12, 12];
  const total = (t: Repartition["tranches"][number]) => t.femmes + t.hommes + t.indetermine;
  const reperes = graduation(Math.max(1, ...r.tranches.map(total)));
  const maximum = reperes[reperes.length - 1]!;
  const largeur = (l - g - d) / r.tranches.length;
  const y = (v: number) => h - b - (v * (h - b - haut)) / maximum;
  return (
    <svg
      viewBox={`0 0 ${l} ${h}`}
      role="img"
      aria-label="Répartition des patients par tranche d'âge et par sexe"
      style={{ width: "100%" }}
    >
      {reperes.map((v) => (
        <g key={v}>
          <line x1={g} x2={l - d} y1={y(v)} y2={y(v)} stroke="#f5d5c5" />
          <text x={g - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#5f564e">
            {v}
          </text>
        </g>
      ))}
      {r.tranches.map((t, i) => {
        const x = g + i * largeur + largeur * 0.2;
        let cumul = 0;
        return (
          <g key={t.tranche}>
            {series.map((s) => {
              const valeur = t[s.cle];
              const bas = y(cumul);
              cumul += valeur;
              return valeur === 0 ? null : (
                <rect key={s.cle} x={x} y={y(cumul)} width={largeur * 0.6} height={bas - y(cumul)} fill={s.couleur}>
                  <title>{`${t.tranche} : ${valeur} ${s.libelle.toLowerCase()}`}</title>
                </rect>
              );
            })}
            <text x={x + largeur * 0.3} y={y(total(t)) - 5} textAnchor="middle" fontSize="12" fill="#2b2b2b">
              {total(t)}
            </text>
            <text x={x + largeur * 0.3} y={h - 12} textAnchor="middle" fontSize="12" fill="#2b2b2b">
              {t.tranche}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Les patients par tranche d'âge, empilés par sexe. Des nombres, jamais de noms. */
export function RepartitionPatients() {
  const { donnee: r, erreur } = useDonnee(() => window.coeur.repartitionPatients(), []);
  if (erreur) return <p role="alert">{erreur}</p>;
  if (!r) return null;
  const total = r.femmes + r.hommes + r.indetermine;
  return (
    <section className="carte" aria-labelledby="titre-repartition">
      <h2 id="titre-repartition">Répartition des patients</h2>
      {total === 0 ? (
        <p className="discrete">Aucun patient pour le moment.</p>
      ) : (
        <>
          <ul className="legende">
            {series.map((s) => (
              <li key={s.cle}>
                <svg width="14" height="14" aria-hidden="true">
                  <rect width="14" height="14" rx="2" fill={s.couleur} />
                </svg>{" "}
                {s.libelle} ({r[s.cle]})
              </li>
            ))}
          </ul>
          <Graphique r={r} />
          <details>
            <summary>Voir les chiffres</summary>
            <table className="lecture">
              <thead>
                <tr>
                  <th scope="col">Tranche d'âge</th>
                  <th scope="col" className="nombre">Femmes</th>
                  <th scope="col" className="nombre">Hommes</th>
                  <th scope="col" className="nombre">Indéterminé</th>
                </tr>
              </thead>
              <tbody>
                {r.tranches.map((t) => (
                  <tr key={t.tranche}>
                    <th scope="row">{t.tranche}</th>
                    <td className="nombre">{t.femmes}</td>
                    <td className="nombre">{t.hommes}</td>
                    <td className="nombre">{t.indetermine}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
