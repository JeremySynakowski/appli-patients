import type { Aller } from "./App";
import { useDonnee } from "./outils";

/** Bandeau affiché quand les dossiers ne sont plus protégés par une sauvegarde récente. */
export function AlerteSauvegarde({ cles, aller }: { cles: unknown[]; aller: Aller }) {
  const { donnee: etat } = useDonnee(() => window.coeur.etatSauvegarde(), cles);
  if (!etat || (!etat.alerte && !etat.echec)) return null;

  return (
    <div className="avertissement" role="alert">
      <strong>
        {etat.echec ? "La dernière sauvegarde a échoué." : "Aucune sauvegarde réussie depuis plus de 7 jours."}
      </strong>{" "}
      {etat.echec}{" "}
      <button className="lien" onClick={() => aller({ nom: "reglages" })}>
        {etat.configuree ? "Vérifier la sauvegarde" : "Configurer la sauvegarde"}
      </button>
    </div>
  );
}
