import { useState, type FormEvent } from "react";
import type { Compte } from "../coeur/types";
import { ChampCode } from "./ChampCode";
import { messageDe, useDonnee } from "./outils";

type Saisie = Record<string, string>;

function codeConfirme({ code, confirmation }: Saisie): string {
  if (code !== confirmation) throw new Error("Les deux codes sont différents.");
  return code!;
}

/** Les comptes des remplaçants, gérés par le titulaire. */
export function Comptes() {
  const [version, setVersion] = useState(0);
  /** La saisie ouverte : un seul formulaire à la fois. */
  const [saisie, setSaisie] = useState<{ action: "creer" } | { action: "renommer" | "code"; compte: Compte }>();
  const [erreur, setErreur] = useState("");
  const { donnee: comptes, erreur: erreurLecture } = useDonnee(() => window.coeur.listerComptes(), [version]);
  const remplacants = comptes?.filter((c) => c.role === "remplacant");

  function ouvrir(nouvelle: typeof saisie) {
    setErreur("");
    setSaisie(nouvelle);
  }

  async function executer(operation: () => Promise<unknown>) {
    setErreur("");
    try {
      await operation();
      setSaisie(undefined);
      setVersion((v) => v + 1);
    } catch (e) {
      setErreur(messageDe(e));
    }
  }

  function envoyer(operation: (valeurs: Saisie) => Promise<unknown>) {
    return (evenement: FormEvent<HTMLFormElement>) => {
      evenement.preventDefault();
      const valeurs = Object.fromEntries(new FormData(evenement.currentTarget)) as Saisie;
      void executer(async () => operation(valeurs));
    };
  }

  const boutons = (libelle: string) => (
    <div className="actions large">
      <button className="principal" type="submit">
        {libelle}
      </button>
      <button className="secondaire" type="button" onClick={() => ouvrir(undefined)}>
        Annuler
      </button>
    </div>
  );

  return (
    <section className="carte">
      <h2>Remplaçants</h2>
      <p>
        Chaque remplaçant se connecte avec son propre code. Il voit les fiches et les séances et facture les
        siennes, mais n'a accès ni à la liste des factures, ni à la comptabilité, ni à la configuration.
      </p>
      {erreurLecture && <p role="alert">{erreurLecture}</p>}
      {erreur && <p role="alert">{erreur}</p>}
      {remplacants?.map((compte) => (
        <div className="actions compte" key={compte.id}>
          <strong>
            {compte.nom}
            {!compte.actif && " (désactivé)"}
          </strong>
          <button className="lien" onClick={() => ouvrir({ action: "renommer", compte })}>
            Renommer
          </button>
          <button className="lien" onClick={() => ouvrir({ action: "code", compte })}>
            Nouveau code
          </button>
          <button
            className="lien"
            onClick={() =>
              executer(() =>
                compte.actif ? window.coeur.desactiverCompte(compte.id) : window.coeur.reactiverCompte(compte.id),
              )
            }
          >
            {compte.actif ? "Désactiver" : "Réactiver"}
          </button>
        </div>
      ))}
      {!saisie && (
        <button className="secondaire" onClick={() => ouvrir({ action: "creer" })}>
          Ajouter un remplaçant
        </button>
      )}
      {saisie?.action === "creer" && (
        <form onSubmit={envoyer((v) => window.coeur.creerCompte(v.nom!, codeConfirme(v)))}>
          <fieldset>
            <legend>Nouveau remplaçant</legend>
            <label className="large">
              Prénom et nom
              <input name="nom" required autoFocus />
            </label>
            <ChampCode nom="code" libelle="Code" />
            <ChampCode nom="confirmation" libelle="Confirmez le code" />
            {boutons("Créer le compte")}
          </fieldset>
        </form>
      )}
      {saisie?.action === "renommer" && (
        <form key={saisie.compte.id} onSubmit={envoyer((v) => window.coeur.renommerCompte(saisie.compte.id, v.nom!))}>
          <fieldset>
            <legend>Renommer {saisie.compte.nom}</legend>
            <label className="large">
              Prénom et nom
              <input name="nom" required autoFocus defaultValue={saisie.compte.nom} />
            </label>
            {boutons("Renommer")}
          </fieldset>
        </form>
      )}
      {saisie?.action === "code" && (
        <form
          key={saisie.compte.id}
          onSubmit={envoyer((v) => window.coeur.changerCodeCompte(saisie.compte.id, codeConfirme(v)))}
        >
          <fieldset>
            <legend>Nouveau code de {saisie.compte.nom}</legend>
            <ChampCode nom="code" libelle="Nouveau code" focus />
            <ChampCode nom="confirmation" libelle="Confirmez le nouveau code" />
            {boutons("Changer le code")}
          </fieldset>
        </form>
      )}
    </section>
  );
}
