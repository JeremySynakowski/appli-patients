import { useState } from "react";
import { useSession } from "./Session";
import { useDonnee } from "./outils";
import { douzeMois, periodeDe, raccourcis, type Raccourci } from "./periodes";

type Choix = Raccourci | typeof douzeMois | "Personnalisé";

/** Des barres horizontales : le nombre est toujours écrit, la barre n'est qu'un repère. */
function Repartition({ titre, lignes }: { titre: string; lignes: Array<{ nom: string; nombre: number }> }) {
  const maximum = Math.max(1, ...lignes.map((l) => l.nombre));
  const total = lignes.reduce((t, l) => t + l.nombre, 0);
  return (
    <section className="carte">
      <h2>{titre}</h2>
      {total === 0 ? (
        <p>Aucune donnée sur cette période.</p>
      ) : (
        <table className="repartition">
          <tbody>
            {lignes.map((l) => (
              <tr key={l.nom}>
                <th scope="row">{l.nom}</th>
                <td className="barre">
                  <span style={{ width: `${(l.nombre / maximum) * 100}%` }} />
                </td>
                <td>{l.nombre}</td>
                <td>{Math.round((l.nombre / total) * 100)} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Patients vus, âge, sexe et types de consultation sur une période. Des nombres, jamais de montants. */
export function PageStatistiques() {
  const { estAdmin } = useSession();
  const [choix, setChoix] = useState<Choix>(douzeMois);
  const [{ du, au }, setPeriode] = useState(() => periodeDe(douzeMois));
  const [praticienId, setPraticienId] = useState<number | null>(null);
  const { donnee: comptes } = useDonnee(async () => (estAdmin ? window.coeur.listerComptes() : []), [estAdmin]);
  const { donnee: s, erreur } = useDonnee(() => window.coeur.statistiques(du, au, praticienId), [du, au, praticienId]);

  function choisir(nom: Choix, periode?: { du: string; au: string }) {
    setChoix(nom);
    if (periode) setPeriode(periode);
  }

  return (
    <>
      <h1>Statistiques</h1>
      <div className="actions periodes">
        {([douzeMois, ...raccourcis.map(([nom]) => nom)] as const).map((nom) => (
          <button
            key={nom}
            className="secondaire"
            aria-pressed={choix === nom}
            onClick={() => choisir(nom, periodeDe(nom))}
          >
            {nom}
          </button>
        ))}
        <button className="secondaire" aria-pressed={choix === "Personnalisé"} onClick={() => choisir("Personnalisé")}>
          Personnalisé
        </button>
      </div>
      <div className="actions periodes">
        <label>
          Du
          <input type="date" value={du} onChange={(e) => choisir("Personnalisé", { du: e.target.value, au })} />
        </label>
        <label>
          Au
          <input type="date" value={au} onChange={(e) => choisir("Personnalisé", { du, au: e.target.value })} />
        </label>
        {estAdmin && comptes && comptes.length > 1 && (
          <label>
            Praticien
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
        )}
      </div>
      {erreur && <p role="alert">{erreur}</p>}
      {!erreur && s && (
        <>
          <section className="carte">
            <p>
              Patients vus : <strong>{s.patientsVus}</strong>
            </p>
            <p>
              Séances : <strong>{s.nombreSeances}</strong>
            </p>
          </section>
          <Repartition
            titre="Patients par tranche d'âge"
            lignes={s.parAge.map((l) => ({ nom: l.tranche, nombre: l.nombre }))}
          />
          <Repartition
            titre="Patients par sexe"
            lignes={[
              { nom: "Femmes", nombre: s.parSexe.femmes },
              { nom: "Hommes", nombre: s.parSexe.hommes },
              { nom: "Non renseigné", nombre: s.parSexe.nonRenseigne },
            ]}
          />
          <Repartition
            titre="Séances par type de consultation"
            lignes={s.parType.map((l) => ({ nom: l.nom, nombre: l.nombre }))}
          />
        </>
      )}
    </>
  );
}
