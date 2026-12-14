import type { Aller } from "./App";
import { useDonnee } from "./outils";

/** L'entrée de la Configuration vers le modèle de fiche, où l'on personnalise les champs sur place. */
export function ChampsPersonnalises({ aller }: { aller: Aller }) {
  const { donnee: types = [] } = useDonnee(() => window.coeur.listerTypesSeance(), []);
  const retour = { nom: "reglages" } as const;
  return (
    <section className="carte">
      <h2>Champs personnalisés</h2>
      <p>
        Ajoutez vos propres champs à la fiche patient ou aux séances d'un type de consultation. Vous les personnalisez
        dans un modèle de la fiche, sans aucun patient : on y voit où chaque champ apparaîtra.
      </p>
      <div className="actions">
        <button className="secondaire" onClick={() => aller({ nom: "personnaliser", cible: null, retour })}>
          Personnaliser la fiche patient
        </button>
        {types.map((t) => (
          <button
            key={t.id}
            className="secondaire"
            onClick={() => aller({ nom: "personnaliser", cible: t.id, retour })}
          >
            Personnaliser la séance « {t.nom} »
          </button>
        ))}
      </div>
    </section>
  );
}
