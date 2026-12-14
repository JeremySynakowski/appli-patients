import { useState } from "react";

/** Une douleur de 0 à 10, saisie d'un clic. Une case radio par valeur : les flèches du clavier fonctionnent. */
export function EchelleEva({ nom, libelle, defaut }: { nom: string; libelle: string; defaut: number | null }) {
  const [valeur, setValeur] = useState<number | null>(defaut);
  return (
    <fieldset className="eva-echelle large" role="radiogroup" aria-label={libelle}>
      <legend>{libelle}</legend>
      <div className="eva-valeurs">
        {Array.from({ length: 11 }, (_, i) => (
          <label key={i} className={valeur === i ? "choisie" : undefined}>
            <input type="radio" name={nom} value={i} checked={valeur === i} onChange={() => setValeur(i)} />
            <span>{i}</span>
          </label>
        ))}
        <button className="lien" type="button" disabled={valeur === null} onClick={() => setValeur(null)}>
          Effacer
        </button>
      </div>
    </fieldset>
  );
}
