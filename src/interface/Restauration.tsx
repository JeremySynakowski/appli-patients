import { useState, type FormEvent } from "react";
import { messageDe } from "./outils";

/** Choix d'un fichier de sauvegarde, au premier lancement ou depuis les réglages. */
export function Restauration({ annuler }: { annuler: () => void }) {
  const [fichier, setFichier] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function restaurer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const { motDePasse } = Object.fromEntries(new FormData(evenement.currentTarget)) as Record<string, string>;
    setErreur("");
    setEnCours(true);
    try {
      if (!fichier) throw new Error("Choisissez un fichier de sauvegarde.");
      await window.coeur.restaurerSauvegarde(fichier, motDePasse!);
      // La fenêtre se recharge d'elle-même sur les données restaurées.
    } catch (e) {
      setErreur(messageDe(e));
      setEnCours(false);
    }
  }

  return (
    <form onSubmit={restaurer} className="restauration">
      <div className="avertissement">
        <p>
          Les données actuelles seront <strong>remplacées</strong> par celles de la sauvegarde (une copie en
          est gardée sur ce PC). Le code demandé ensuite sera celui que vous utilisiez au moment de la
          sauvegarde.
        </p>
        <p>
          Les factures émises après cette sauvegarde disparaîtront de l'application : il vous sera demandé de
          reprendre la numérotation après la dernière que vous avez remise.
        </p>
      </div>
      <label>
        Fichier de sauvegarde
        <input name="fichier" value={fichier} readOnly placeholder="Aucun fichier choisi" onChange={(e) => setFichier(e.target.value)} />
      </label>
      <button
        type="button"
        className="secondaire"
        onClick={async () => setFichier((await window.systeme.choisirSauvegarde()) || fichier)}
      >
        Choisir…
      </button>
      <label>
        Mot de passe de sauvegarde
        <input name="motDePasse" type="password" required />
      </label>
      {erreur && <p role="alert">{erreur}</p>}
      <div className="actions">
        <button className="principal" type="submit" disabled={enCours}>
          Restaurer cette sauvegarde
        </button>
        <button type="button" className="secondaire" onClick={annuler}>
          Annuler
        </button>
      </div>
    </form>
  );
}
