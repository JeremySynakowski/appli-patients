import { useState, type FormEvent, type ReactNode } from "react";
import logo from "../../assets/logo.webp";
import type { Compte } from "../coeur/types";
import { ChampCode } from "./ChampCode";
import { messageDe, useDonnee } from "./outils";
import { Restauration } from "./Restauration";
import { Session } from "./Session";

function Ecran({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <main className="verrou">
      <img src={logo} alt="Emmeline Noe, ostéopathe D.O" width={284} height={66} />
      <h1>{titre}</h1>
      {children}
    </main>
  );
}

/** N'affiche l'application qu'une fois le bon code donné. */
export function Verrou({ children }: { children: ReactNode }) {
  // Change à chaque déconnexion : tout repart d'un écran neuf.
  const [session, setSession] = useState(0);

  async function deconnecter() {
    await window.coeur.deconnecter();
    setSession((s) => s + 1);
  }

  return (
    <Porte key={session} deconnecter={deconnecter}>
      {children}
    </Porte>
  );
}

function Porte({ children, deconnecter }: { children: ReactNode; deconnecter: () => void }) {
  const { donnee, erreur: erreurLecture } = useDonnee(
    () =>
      Promise.all([window.coeur.etatAcces(), window.coeur.comptesDeConnexion(), window.coeur.compteConnecte()]),
    [],
  );
  const [connecte, setConnecte] = useState<Compte>();
  /** La personne qui a dit vouloir se connecter. */
  const [choisi, setChoisi] = useState<Compte>();
  const [oubli, setOubli] = useState(false);
  const [restauration, setRestauration] = useState(false);
  const [codeSecours, setCodeSecours] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  if (erreurLecture) return <p role="alert">{erreurLecture}</p>;
  if (!donnee) return null;
  const [etatInitial, comptes, dejaConnecte] = donnee;
  const compte = connecte ?? dejaConnecte;

  async function entrer() {
    setConnecte((await window.coeur.compteConnecte())!);
  }

  // Le code de secours reste à l'écran jusqu'à ce qu'il soit noté.
  if (codeSecours) {
    return (
      <Ecran titre="Notez votre code de secours">
        <p>
          Recopiez-le sur papier et rangez-le en lieu sûr. Il permet de choisir un nouveau code si vous
          oubliez le vôtre, et <strong>ne sera plus jamais affiché</strong>.
        </p>
        <p className="code-secours">{codeSecours}</p>
        <button className="principal" onClick={() => entrer().then(() => setCodeSecours(""))}>
          J'ai noté mon code de secours
        </button>
      </Ecran>
    );
  }

  if (compte) return <Session.Provider value={{ compte, deconnecter }}>{children}</Session.Provider>;

  function soumettre(action: (saisie: Record<string, string>) => Promise<void>) {
    return async (evenement: FormEvent<HTMLFormElement>) => {
      evenement.preventDefault();
      const formulaire = evenement.currentTarget;
      const saisie = Object.fromEntries(new FormData(formulaire)) as Record<string, string>;
      setEnCours(true);
      setErreur("");
      try {
        await action(saisie);
      } catch (e) {
        setErreur(messageDe(e));
        formulaire.reset();
        formulaire.querySelector("input")?.focus();
      } finally {
        setEnCours(false);
      }
    };
  }

  function confirmer({ code, confirmation }: Record<string, string>) {
    if (code !== confirmation) throw new Error("Les deux codes sont différents.");
    return code!;
  }

  const bas = (libelle: string) => (
    <>
      {erreur && <p role="alert">{erreur}</p>}
      <button className="principal" type="submit" disabled={enCours}>
        {libelle}
      </button>
    </>
  );

  if (etatInitial === "a_creer" && restauration) {
    return (
      <Ecran titre="Restaurer une sauvegarde">
        <Restauration annuler={() => setRestauration(false)} />
      </Ecran>
    );
  }

  if (etatInitial === "a_creer") {
    return (
      <Ecran titre="Choisissez votre code">
        <p>Ce code à 4 chiffres sera demandé à chaque ouverture.</p>
        <form
          onSubmit={soumettre(async (saisie) => {
            const { codeSecours } = await window.coeur.creerCode(confirmer(saisie));
            setCodeSecours(codeSecours);
          })}
        >
          <ChampCode nom="code" libelle="Code" focus />
          <ChampCode nom="confirmation" libelle="Confirmez le code" />
          {bas("Créer le code")}
        </form>
        <button className="lien" onClick={() => setRestauration(true)}>
          J'ai une sauvegarde à restaurer
        </button>
      </Ecran>
    );
  }

  if (oubli) {
    return (
      <Ecran titre="Code oublié">
        <form
          key="oubli"
          onSubmit={soumettre(async (saisie) => {
            const reponse = await window.coeur.reinitialiserCode(saisie.secours!, confirmer(saisie));
            setCodeSecours(reponse.codeSecours);
          })}
        >
          <label>
            Code de secours
            <input name="secours" required autoFocus autoComplete="off" />
          </label>
          <ChampCode nom="code" libelle="Nouveau code" />
          <ChampCode nom="confirmation" libelle="Confirmez le nouveau code" />
          {bas("Changer le code")}
        </form>
        <button className="lien" onClick={() => (setOubli(false), setErreur(""))}>
          Retour
        </button>
      </Ecran>
    );
  }

  // Seul sur ce PC, le titulaire n'a pas à se désigner.
  const personne = comptes.length === 1 ? comptes[0] : choisi;

  if (!personne) {
    return (
      <Ecran titre="Qui se connecte ?">
        <div className="choix">
          {comptes.map((c) => (
            <button key={c.id} className="secondaire" onClick={() => setChoisi(c)}>
              {c.nom}
            </button>
          ))}
        </div>
      </Ecran>
    );
  }

  return (
    <Ecran titre="Saisissez votre code">
      {comptes.length > 1 && <p>{personne.nom}</p>}
      <form
        key={personne.id}
        onSubmit={soumettre(async ({ code }) => {
          await window.coeur.deverrouiller(code!, personne.id);
          await entrer();
        })}
      >
        <ChampCode nom="code" libelle="Code" focus />
        {bas("Ouvrir")}
      </form>
      {personne.role === "admin" ? (
        <button className="lien" onClick={() => (setOubli(true), setErreur(""))}>
          Code oublié ?
        </button>
      ) : (
        <p>Code oublié ? Le titulaire peut vous en donner un nouveau.</p>
      )}
      {comptes.length > 1 && (
        <button className="lien" onClick={() => (setChoisi(undefined), setErreur(""))}>
          Changer de personne
        </button>
      )}
    </Ecran>
  );
}
