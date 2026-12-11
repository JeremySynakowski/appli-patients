import { useState, type FormEvent } from "react";
import { messageDe, useDonnee } from "./outils";

const dateEtHeure = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" });

export function Sauvegarde({ apresSauvegarde }: { apresSauvegarde: () => void }) {
  const [version, setVersion] = useState(0);
  const { donnee: etat, erreur: erreurLecture } = useDonnee(() => window.coeur.etatSauvegarde(), [version]);
  const [configurer, setConfigurer] = useState(false);
  const [dossier, setDossier] = useState("");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  if (erreurLecture) return <p role="alert">{erreurLecture}</p>;
  if (!etat) return null;

  async function executer(action: () => Promise<void>) {
    setEnCours(true);
    setErreur("");
    setMessage("");
    try {
      await action();
      setMessage("Sauvegarde réussie.");
      setConfigurer(false);
    } catch (e) {
      setErreur(messageDe(e));
    } finally {
      setEnCours(false);
      setVersion((v) => v + 1);
      apresSauvegarde();
    }
  }

  async function enregistrer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const { motDePasse, confirmation } = Object.fromEntries(new FormData(evenement.currentTarget)) as Record<
      string,
      string
    >;
    await executer(async () => {
      if (!dossier) throw new Error("Choisissez un dossier de sauvegarde.");
      if (motDePasse !== confirmation) throw new Error("Les deux mots de passe sont différents.");
      await window.coeur.configurerSauvegarde(dossier, motDePasse!);
    });
  }

  const formulaire = !etat.configuree || configurer;

  return (
    <section className="carte">
      <h2>Sauvegarde</h2>
      {etat.configuree ? (
        <>
          <p>
            Dossier : <strong>{etat.dossier}</strong>
          </p>
          <p>
            Dernière sauvegarde réussie :{" "}
            {etat.derniere ? dateEtHeure.format(new Date(etat.derniere)) : "aucune"}. Une sauvegarde est
            faite à chaque fermeture.
          </p>
        </>
      ) : (
        <p>
          Choisissez une clé USB ou un disque externe. Les dossiers y seront copiés, chiffrés, à chaque
          fermeture.
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {erreur && <p role="alert">{erreur}</p>}

      {formulaire ? (
        <form onSubmit={enregistrer} className="sauvegarde">
          <label>
            Dossier de sauvegarde
            <input name="dossier" value={dossier} readOnly placeholder="Aucun dossier choisi" onChange={(e) => setDossier(e.target.value)} />
          </label>
          <button
            type="button"
            className="secondaire"
            onClick={async () => setDossier((await window.systeme.choisirDossier()) || dossier)}
          >
            Choisir…
          </button>
          <label>
            Mot de passe de sauvegarde
            <input name="motDePasse" type="password" minLength={8} required autoComplete="new-password" />
          </label>
          <label>
            Confirmez le mot de passe
            <input name="confirmation" type="password" required autoComplete="new-password" />
          </label>
          <p className="large">
            <strong>Notez ce mot de passe sur papier.</strong> Sans lui, une sauvegarde ne peut pas être
            relue, et personne ne peut le retrouver.
          </p>
          <div className="actions large">
            <button className="principal" type="submit" disabled={enCours}>
              Activer la sauvegarde
            </button>
            {etat.configuree && (
              <button type="button" className="secondaire" onClick={() => (setConfigurer(false), setErreur(""))}>
                Annuler
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="actions">
          <button className="principal" disabled={enCours} onClick={() => executer(() => window.coeur.sauvegarder())}>
            Sauvegarder maintenant
          </button>
          <button className="secondaire" onClick={() => (setConfigurer(true), setDossier(etat.dossier), setMessage(""))}>
            Changer de dossier ou de mot de passe
          </button>
        </div>
      )}
    </section>
  );
}
