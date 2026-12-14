import { useState, type FormEvent } from "react";
import { ChampCode } from "./ChampCode";
import { messageDe } from "./outils";

export function ChangerCode() {
  const [erreur, setErreur] = useState("");
  const [reussi, setReussi] = useState(false);

  async function changer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const formulaire = evenement.currentTarget;
    const { actuel, code, confirmation } = Object.fromEntries(new FormData(formulaire)) as Record<string, string>;
    setErreur("");
    setReussi(false);
    try {
      if (code !== confirmation) throw new Error("Les deux codes sont différents.");
      await window.coeur.changerCode(actuel!, code!);
      formulaire.reset();
      setReussi(true);
    } catch (e) {
      setErreur(messageDe(e));
    }
  }

  return (
    <form onSubmit={changer}>
      <section className="carte">
        <h2>Code d'accès</h2>
        <div className="grille-formulaire">
        <ChampCode nom="actuel" libelle="Code actuel" />
        <span />
        <ChampCode nom="code" libelle="Nouveau code" />
        <ChampCode nom="confirmation" libelle="Confirmez le nouveau code" />
        {erreur && <p role="alert">{erreur}</p>}
        {reussi && <p role="status">Votre code a été changé.</p>}
        <div className="actions large">
          <button className="principal" type="submit">
            Changer le code
          </button>
        </div>
        </div>
      </section>
    </form>
  );
}
