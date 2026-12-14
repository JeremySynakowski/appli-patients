import type { Aller } from "./App";

/** L'entrée de la Configuration vers la liste des appareils, qui se personnalise dans le modèle de séance. */
export function Appareils({ aller }: { aller: Aller }) {
  return (
    <section className="carte">
      <h2>Bilan par appareil</h2>
      <p>
        Les appareils proposés dans le bilan d'une séance. Vous adaptez la liste dans un modèle, comme pour les champs :
        ajouter, renommer, déplacer, masquer. Un appareil masqué n'est plus proposé, mais ce qui a déjà été noté, alertes
        comprises, est conservé.
      </p>
      <button
        className="secondaire"
        onClick={() => aller({ nom: "personnaliser", cible: "bilan", retour: { nom: "reglages" } })}
      >
        Personnaliser la liste des appareils
      </button>
    </section>
  );
}
