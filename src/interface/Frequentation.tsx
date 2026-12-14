import { useState } from "react";
import type { ComparaisonMois } from "../coeur/types";
import { useSession } from "./Session";
import { useDonnee } from "./outils";

const moisCourts = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const moisLongs = new Intl.DateTimeFormat("fr-FR", { month: "long" });
/** Une couleur et un tracé par année, pour qu'on les distingue sans la couleur. */
const traits = [
  { couleur: "#27492e", tirets: "" },
  { couleur: "#8a5a00", tirets: "8 4" },
  { couleur: "#5b6f9a", tirets: "2 4" },
  { couleur: "#9a4a5b", tirets: "10 4 2 4" },
  { couleur: "#4a8a8a", tirets: "4 4" },
];

function nomDuMois(annee: number, mois: number): string {
  return `${moisLongs.format(new Date(annee, mois - 1, 1))} ${annee}`;
}

function Courbe({ courbes }: { courbes: Array<{ annee: number; mois: Array<number | null> }> }) {
  const [l, h, g, b, d] = [960, 280, 36, 28, 12];
  const maximum = Math.max(5, ...courbes.flatMap((c) => c.mois.filter((v): v is number => v !== null)));
  const x = (i: number) => g + (i * (l - g - d)) / 11;
  const y = (v: number) => h - b - (v * (h - b - 12)) / maximum;
  return (
    <>
      <svg viewBox={`0 0 ${l} ${h}`} role="img" aria-label="Séances par mois" style={{ width: "100%" }}>
        {[0, 0.5, 1].map((p) => (
          <g key={p}>
            <line x1={g} x2={l - d} y1={y(maximum * p)} y2={y(maximum * p)} stroke="#f5d5c5" />
            <text x={g - 6} y={y(maximum * p) + 4} textAnchor="end" fontSize="11" fill="#2b2b2b">
              {Math.round(maximum * p)}
            </text>
          </g>
        ))}
        {moisCourts.map((m, i) => (
          <text key={m} x={x(i)} y={h - 8} textAnchor="middle" fontSize="11" fill="#2b2b2b">
            {m}
          </text>
        ))}
        {courbes.map((c, k) => {
          const trait = traits[k % traits.length]!;
          const points = c.mois.flatMap((v, i) => (v === null ? [] : [[x(i), y(v)] as const]));
          return (
            <g key={c.annee} stroke={trait.couleur} fill={trait.couleur}>
              <polyline
                points={points.map((p) => p.join(",")).join(" ")}
                fill="none"
                strokeWidth={k === 0 ? 3 : 2}
                strokeDasharray={trait.tirets}
              />
              {points.map(([px, py], i) => (
                <circle key={i} cx={px} cy={py} r="3" stroke="none" />
              ))}
            </g>
          );
        })}
      </svg>
      <ul className="legende">
        {courbes.map((c, k) => (
          <li key={c.annee}>
            <svg width="28" height="8" aria-hidden="true">
              <line
                x1="0"
                x2="28"
                y1="4"
                y2="4"
                stroke={traits[k % traits.length]!.couleur}
                strokeWidth="3"
                strokeDasharray={traits[k % traits.length]!.tirets}
              />
            </svg>{" "}
            {c.annee}
          </li>
        ))}
      </ul>
      <details>
        <summary>Voir les chiffres</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Mois</th>
              {courbes.map((c) => (
                <th key={c.annee} scope="col">
                  {c.annee}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {moisCourts.map((m, i) => (
              <tr key={m}>
                <th scope="row">{m}</th>
                {courbes.map((c) => (
                  <td key={c.annee}>{c.mois[i] ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

/** Les séances d'un mois, avec l'écart par rapport au même mois un an plus tôt. */
function Mois({ titre, m }: { titre: string; m: ComparaisonMois }) {
  const ecart = m.ecart === 0 ? "autant que" : `${Math.abs(m.ecart)} de ${m.ecart > 0 ? "plus" : "moins"} qu'en`;
  return (
    <div>
      <p>
        <strong>{titre}</strong> ({nomDuMois(m.annee, m.mois)})
      </p>
      <p className="chiffre">{m.nombre}</p>
      <p>
        {ecart} {nomDuMois(m.annee - 1, m.mois)} ({m.memeMoisAnneePrecedente}).
      </p>
    </div>
  );
}

/** Le nombre de séances, jamais un montant. Un remplaçant ne voit que les siennes. */
export function Frequentation() {
  const { estAdmin } = useSession();
  const [praticienId, setPraticienId] = useState<number | null>(null);
  const [comparees, setComparees] = useState<number[]>([]);
  const { donnee: comptes } = useDonnee(
    async () => (estAdmin ? window.coeur.listerComptes() : []),
    [estAdmin],
  );
  const { donnee, erreur } = useDonnee(
    () => window.coeur.frequentation(praticienId, comparees),
    [praticienId, comparees],
  );

  if (erreur) return <p role="alert">{erreur}</p>;
  if (!donnee) return null;
  const { moisDernier, moisEnCours } = donnee;

  function basculer(annee: number) {
    setComparees((a) => (a.includes(annee) ? a.filter((x) => x !== annee) : [...a, annee]));
  }

  return (
    <section className="carte" aria-labelledby="titre-frequentation">
      <h2 id="titre-frequentation">Fréquentation</h2>
      {estAdmin && comptes && comptes.length > 1 && (
        <p>
          <label>
            Praticien{" "}
            <select
              value={praticienId ?? ""}
              onChange={(e) => setPraticienId(e.target.value === "" ? null : Number(e.target.value))}
            >
              <option value="">Tout le cabinet</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
          </label>
        </p>
      )}
      <div className="mois-compares">
        <Mois titre="Séances du mois en cours" m={moisEnCours} />
        <Mois titre="Séances du mois dernier" m={moisDernier} />
      </div>
      <h3>Séances par mois</h3>
      {donnee.anneesDisponibles.length > 0 && (
        <fieldset className="comparaison">
          <legend>Comparer avec</legend>
          {donnee.anneesDisponibles.map((annee) => (
            <label key={annee}>
              <input type="checkbox" checked={comparees.includes(annee)} onChange={() => basculer(annee)} /> {annee}
            </label>
          ))}
        </fieldset>
      )}
      <Courbe courbes={donnee.courbes} />
    </section>
  );
}
