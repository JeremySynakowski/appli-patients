import { Tuile, Tuiles } from "./Composants";
import { useState } from "react";
import { useSession } from "./Session";
import { useDonnee } from "./outils";
import { periodeInitiale, SelecteurPeriode, type Periode } from "./SelecteurPeriode";

/** Des barres horizontales : le nombre est toujours écrit, la barre n'est qu'un repère. */
function Repartition({ titre, lignes }: { titre: string; lignes: Array<{ nom: string; nombre: number }> }) {
  const maximum = Math.max(1, ...lignes.map((l) => l.nombre));
  const total = lignes.reduce((t, l) => t + l.nombre, 0);
  // Une ligne sans donnée (« Non renseigné : 0 % ») n'apporte rien : on ne montre que ce qui compte.
  const utiles = lignes.filter((l) => l.nombre > 0);
  return (
    <section className="carte">
      <h2>{titre}</h2>
      {total === 0 ? (
        <p>Aucune donnée sur cette période.</p>
      ) : (
        <table className="repartition">
          <tbody>
            {utiles.map((l) => (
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
  const [periode, setPeriode] = useState<Periode>(() => periodeInitiale("12 derniers mois"));
  const { du, au } = periode;
  const [praticienId, setPraticienId] = useState<number | null>(null);
  const { donnee: comptes } = useDonnee(async () => (estAdmin ? window.coeur.listerComptes() : []), [estAdmin]);
  const { donnee: s, erreur } = useDonnee(() => window.coeur.statistiques(du, au, praticienId), [du, au, praticienId]);

  return (
    <>
      <h1>Statistiques</h1>
      <SelecteurPeriode periode={periode} changer={setPeriode} avecDouzeMois />
      <div className="actions periodes">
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
          <Tuiles>
            <Tuile libelle="Patients vus" valeur={s.patientsVus} />
            <Tuile libelle="Séances" valeur={s.nombreSeances} />
          </Tuiles>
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
