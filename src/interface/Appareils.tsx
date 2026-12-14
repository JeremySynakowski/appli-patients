import { useState, type FormEvent } from "react";
import { messageDe, useDonnee } from "./outils";

/** La liste des appareils du bilan, adaptée par le titulaire. Un appareil se masque, ne se supprime jamais. */
export function Appareils() {
  const [version, setVersion] = useState(0);
  /** La saisie ouverte : un nouvel appareil, un appareil à renommer, ou aucune. */
  const [saisie, setSaisie] = useState<"nouveau" | number>();
  const [erreur, setErreur] = useState("");
  const { donnee: appareils, erreur: erreurLecture } = useDonnee(() => window.coeur.listerAppareils(), [version]);

  function ouvrir(nouvelle: typeof saisie) {
    setErreur("");
    setSaisie(nouvelle);
  }

  async function executer(operation: () => Promise<unknown>) {
    setErreur("");
    try {
      await operation();
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      setErreur(messageDe(e));
      return false;
    }
  }

  function formulaire(titre: string, enregistrer: (nom: string) => Promise<unknown>, nom = "") {
    return (
      <form
        key={titre}
        onSubmit={async (evenement: FormEvent<HTMLFormElement>) => {
          evenement.preventDefault();
          const valeur = String(new FormData(evenement.currentTarget).get("nom"));
          if (await executer(() => enregistrer(valeur))) setSaisie(undefined);
        }}
      >
        <fieldset>
          <legend>{titre}</legend>
          <label>
            Nom *
            <input name="nom" required autoFocus defaultValue={nom} />
          </label>
          <div className="actions large">
            <button className="principal" type="submit">
              Enregistrer l'appareil
            </button>
            <button className="secondaire" type="button" onClick={() => ouvrir(undefined)}>
              Annuler
            </button>
          </div>
        </fieldset>
      </form>
    );
  }

  return (
    <section className="carte">
      <h2>Bilan par appareil</h2>
      <p>
        Les appareils proposés dans le bilan d'une séance. Un appareil masqué n'est plus proposé, mais ce qui a déjà
        été noté, alertes comprises, est conservé.
      </p>
      {erreurLecture && <p role="alert">{erreurLecture}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {appareils?.map((appareil, rang) => (
        <div className="actions compte" key={appareil.id}>
          <strong>
            {appareil.nom}
            {appareil.masque && " (masqué)"}
          </strong>
          <button className="lien" onClick={() => ouvrir(appareil.id)}>
            Renommer
          </button>
          <button
            className="lien"
            disabled={rang === 0}
            aria-label={`Monter ${appareil.nom}`}
            onClick={() => executer(() => window.coeur.deplacerAppareil(appareil.id, -1))}
          >
            Monter
          </button>
          <button
            className="lien"
            disabled={rang === appareils.length - 1}
            aria-label={`Descendre ${appareil.nom}`}
            onClick={() => executer(() => window.coeur.deplacerAppareil(appareil.id, 1))}
          >
            Descendre
          </button>
          <button
            className="lien"
            onClick={() =>
              executer(() =>
                appareil.masque
                  ? window.coeur.afficherAppareil(appareil.id)
                  : window.coeur.masquerAppareil(appareil.id),
              )
            }
          >
            {appareil.masque ? "Réafficher" : "Masquer"}
          </button>
        </div>
      ))}
      {saisie === undefined && (
        <button className="secondaire" onClick={() => ouvrir("nouveau")}>
          Ajouter un appareil
        </button>
      )}
      {saisie === "nouveau" && formulaire("Nouvel appareil", (nom) => window.coeur.creerAppareil(nom))}
      {appareils
        ?.filter((a) => a.id === saisie)
        .map((a) => formulaire(`Renommer « ${a.nom} »`, (nom) => window.coeur.renommerAppareil(a.id, nom), a.nom))}
    </section>
  );
}
