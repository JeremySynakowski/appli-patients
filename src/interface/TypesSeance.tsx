import { useState, type FormEvent } from "react";
import type { Aller } from "./App";
import type { SaisieTypeSeance, TypeSeance } from "../coeur/types";
import { enCentimes, formaterMontant, messageDe, useDonnee } from "./outils";

function saisieDe(formulaire: HTMLFormElement): SaisieTypeSeance {
  const { nom, tarif } = Object.fromEntries(new FormData(formulaire)) as Record<string, string>;
  // Le modèle de compte rendu se règle dans le modèle de séance : il n'est pas touché ici.
  return { nom: nom!, tarifCentimes: tarif ? enCentimes(tarif) : null };
}

/** Les types de consultation et leurs tarifs, gérés par le titulaire. */
export function TypesSeance({ aller }: { aller: Aller }) {
  const [version, setVersion] = useState(0);
  /** La saisie ouverte : un nouveau type, un type existant, ou aucune. */
  const [saisie, setSaisie] = useState<"nouveau" | number>();
  const [erreur, setErreur] = useState("");
  const { donnee: types, erreur: erreurLecture } = useDonnee(() => window.coeur.listerTypesSeance(), [version]);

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

  function formulaire(titre: string, enregistrer: (s: SaisieTypeSeance) => Promise<unknown>, type?: TypeSeance) {
    return (
      <form
        key={type?.id ?? "nouveau"}
        onSubmit={async (evenement: FormEvent<HTMLFormElement>) => {
          evenement.preventDefault();
          const valeurs = saisieDe(evenement.currentTarget);
          if (await executer(() => enregistrer(valeurs))) setSaisie(undefined);
        }}
      >
        <fieldset>
          <legend>{titre}</legend>
          <label>
            Nom *
            <input name="nom" required autoFocus defaultValue={type?.nom ?? ""} />
          </label>
          <label>
            Tarif proposé (€)
            <input
              name="tarif"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="Tarif par défaut"
              defaultValue={type?.tarifCentimes ? type.tarifCentimes / 100 : ""}
            />
          </label>
          <div className="actions large">
            <button className="principal" type="submit">
              Enregistrer le type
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
      <h2>Types de consultation</h2>
      <p>
        Le tarif d'un type est proposé à la facturation ; sans tarif, c'est le tarif par défaut. Un type désactivé
        n'est plus proposé, les séances qui le portent le gardent.
      </p>
      {erreurLecture && <p role="alert">{erreurLecture}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {types?.map((type, rang) => (
        <div className="actions compte" key={type.id}>
          <strong>
            {type.nom}
            {!type.actif && " (désactivé)"}
          </strong>
          <span>{type.tarifCentimes === null ? "Tarif par défaut" : formaterMontant(type.tarifCentimes)}</span>
          <button className="lien" onClick={() => ouvrir(type.id)}>
            Modifier
          </button>
          <button
            className="lien"
            onClick={() => aller({ nom: "personnaliser", cible: type.id, retour: { nom: "reglages" } })}
          >
            Champs et modèle
          </button>
          <button
            className="lien"
            disabled={rang === 0}
            aria-label={`Monter ${type.nom}`}
            onClick={() => executer(() => window.coeur.deplacerTypeSeance(type.id, -1))}
          >
            Monter
          </button>
          <button
            className="lien"
            disabled={rang === types.length - 1}
            aria-label={`Descendre ${type.nom}`}
            onClick={() => executer(() => window.coeur.deplacerTypeSeance(type.id, 1))}
          >
            Descendre
          </button>
          <button
            className="lien"
            onClick={() =>
              executer(() =>
                type.actif
                  ? window.coeur.desactiverTypeSeance(type.id)
                  : window.coeur.reactiverTypeSeance(type.id),
              )
            }
          >
            {type.actif ? "Désactiver" : "Réactiver"}
          </button>
        </div>
      ))}
      {saisie === undefined && (
        <button className="secondaire" onClick={() => ouvrir("nouveau")}>
          Ajouter un type
        </button>
      )}
      {saisie === "nouveau" && formulaire("Nouveau type", (s) => window.coeur.creerTypeSeance(s))}
      {types
        ?.filter((t) => t.id === saisie)
        .map((t) => formulaire(`Modifier « ${t.nom} »`, (s) => window.coeur.modifierTypeSeance(t.id, s), t))}
    </section>
  );
}
