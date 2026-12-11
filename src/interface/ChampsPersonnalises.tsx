import { useState, type FormEvent } from "react";
import type { Champ, NatureChamp } from "../coeur/types";
import { messageDe, useDonnee } from "./outils";

const natures: Record<NatureChamp, string> = {
  texte: "Texte court",
  texte_long: "Texte long",
  case: "Case à cocher",
  liste: "Liste de choix",
  nombre: "Nombre",
  date: "Date",
};

/** Les champs que le titulaire ajoute à la fiche patient et aux séances de chaque type. */
export function ChampsPersonnalises() {
  const [version, setVersion] = useState(0);
  /** La fiche réglée : "" pour la fiche patient, sinon l'identifiant d'un type de séance. */
  const [cible, setCible] = useState("");
  /** La saisie ouverte : un nouveau champ, un champ existant, ou aucune. */
  const [saisie, setSaisie] = useState<"nouveau" | number>();
  const [nature, setNature] = useState<NatureChamp>("texte");
  const [erreur, setErreur] = useState("");
  const { donnee, erreur: erreurLecture } = useDonnee(
    () => Promise.all([window.coeur.listerChamps(), window.coeur.listerTypesSeance()]),
    // La liste des types peut avoir changé plus haut dans la page : on la relit à l'ouverture.
    [version, cible, saisie],
  );
  const [tous = [], types = []] = donnee ?? [];
  const typeId = cible ? Number(cible) : null;
  const champs = tous.filter((c) => c.typeId === typeId);

  function ouvrir(nouvelle: typeof saisie) {
    setErreur("");
    setNature("texte");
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

  function formulaire(champ?: Champ) {
    const natureSaisie = champ?.nature ?? nature;
    return (
      <form
        key={champ?.id ?? "nouveau"}
        onSubmit={async (evenement: FormEvent<HTMLFormElement>) => {
          evenement.preventDefault();
          const valeurs = new FormData(evenement.currentTarget);
          const libelle = String(valeurs.get("libelle"));
          const choix = valeurs.has("choix") ? String(valeurs.get("choix")).split("\n") : undefined;
          const reussi = await executer(() =>
            champ
              ? window.coeur.modifierChamp(champ.id, { libelle, choix })
              : window.coeur.creerChamp({ typeId, libelle, nature, choix }),
          );
          if (reussi) setSaisie(undefined);
        }}
      >
        <fieldset>
          <legend>{champ ? `Modifier « ${champ.libelle} »` : "Nouveau champ"}</legend>
          <label>
            Libellé *
            <input name="libelle" required autoFocus defaultValue={champ?.libelle ?? ""} />
          </label>
          {!champ && (
            <label>
              Nature
              <select value={nature} onChange={(e) => setNature(e.target.value as NatureChamp)}>
                {Object.entries(natures).map(([valeur, libelle]) => (
                  <option key={valeur} value={valeur}>
                    {libelle}
                  </option>
                ))}
              </select>
            </label>
          )}
          {natureSaisie === "liste" && (
            <label className="large">
              Choix proposés, un par ligne *
              <textarea name="choix" rows={4} required defaultValue={champ?.choix.join("\n") ?? ""} />
            </label>
          )}
          <div className="actions large">
            <button className="principal" type="submit">
              Enregistrer le champ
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
      <h2>Champs personnalisés</h2>
      <p>
        Ajoutez vos propres champs à la fiche patient ou aux séances d'un type de consultation. Un champ masqué n'est
        plus affiché, mais ce qui a été saisi est conservé.
      </p>
      <label className="compte">
        Champs de
        <select
          value={cible}
          onChange={(e) => {
            ouvrir(undefined);
            setCible(e.target.value);
          }}
        >
          <option value="">Fiche patient</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              Séance « {t.nom} »
            </option>
          ))}
        </select>
      </label>
      {erreurLecture && <p role="alert">{erreurLecture}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {donnee && champs.length === 0 && <p>Aucun champ ajouté.</p>}
      {champs.map((champ, rang) => (
        <div className="actions compte" key={champ.id}>
          <strong>
            {champ.libelle}
            {champ.masque && " (masqué)"}
          </strong>
          <span>{natures[champ.nature]}</span>
          <button className="lien" onClick={() => ouvrir(champ.id)}>
            Modifier
          </button>
          <button
            className="lien"
            disabled={rang === 0}
            aria-label={`Monter ${champ.libelle}`}
            onClick={() => executer(() => window.coeur.deplacerChamp(champ.id, -1))}
          >
            Monter
          </button>
          <button
            className="lien"
            disabled={rang === champs.length - 1}
            aria-label={`Descendre ${champ.libelle}`}
            onClick={() => executer(() => window.coeur.deplacerChamp(champ.id, 1))}
          >
            Descendre
          </button>
          <button
            className="lien"
            onClick={() =>
              executer(() =>
                champ.masque ? window.coeur.afficherChamp(champ.id) : window.coeur.masquerChamp(champ.id),
              )
            }
          >
            {champ.masque ? "Réafficher" : "Masquer"}
          </button>
        </div>
      ))}
      {saisie === undefined && (
        <button className="secondaire" onClick={() => ouvrir("nouveau")}>
          Ajouter un champ
        </button>
      )}
      {saisie === "nouveau" && formulaire()}
      {champs.filter((c) => c.id === saisie).map(formulaire)}
    </section>
  );
}
