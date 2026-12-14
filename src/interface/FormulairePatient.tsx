import { useNotifier } from "./Notifications";
import { useState, type FormEvent } from "react";
import type { ChampsPatient, Patient, SaisiePatient } from "../coeur/types";
import type { Aller } from "./App";
import { antecedents, formaterJour, messageDe, sexes, useDonnee } from "./outils";
import { lireAntecedentsAppareils, SaisieAntecedentsAppareils } from "./AntecedentsAppareils";
import { champsVisibles, lireSaisie, SaisieChamps } from "./Personnalises";

type Champ = keyof ChampsPatient;

/** Création d'une fiche, ou modification si `id` est fourni. */
export function FormulairePatient({ id, aller }: { id?: number; aller: Aller }) {
  const notifier = useNotifier();
  const { donnee, erreur: erreurLecture } = useDonnee(
    () =>
      Promise.all([
        id === undefined ? null : window.coeur.lirePatient(id),
        window.coeur.listerChamps(),
        // Sans fiche encore : la liste des appareils proposés, rien de coché.
        id === undefined
          ? window.coeur.listerAppareils().then((l) =>
              l.filter((a) => !a.masque).map((a) => ({ appareilId: a.id, appareil: a.nom, masque: false, coche: false, note: "" })),
            )
          : window.coeur.lireAntecedentsAppareils(id),
      ]),
    [id],
  );
  const [doublons, setDoublons] = useState<Patient[]>([]);
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  if (erreurLecture) return <p role="alert">{erreurLecture}</p>;
  if (!donnee) return null;
  const [patient, champs, appareils] = donnee;
  const ajoutes = champsVisibles(champs, null);

  async function enregistrer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const formulaire = new FormData(evenement.currentTarget);
    const saisie = {
      ...Object.fromEntries(formulaire),
      personnalises: lireSaisie(ajoutes, formulaire),
    } as unknown as SaisiePatient;
    setEnCours(true);
    try {
      // Premier envoi : prévenir. Second envoi, avertissement affiché : enregistrer.
      if (doublons.length === 0) {
        const trouves = await window.coeur.chercherDoublons(saisie, id);
        if (trouves.length > 0) {
          setDoublons(trouves);
          return;
        }
      }
      const enregistre =
        id === undefined
          ? await window.coeur.creerPatient(saisie)
          : await window.coeur.modifierPatient(id, saisie);
      await window.coeur.enregistrerAntecedentsAppareils(enregistre.id, lireAntecedentsAppareils(appareils, formulaire));
      notifier(id === undefined ? "Patient créé" : "Fiche enregistrée");
      aller({ nom: "patient", id: enregistre.id });
    } catch (e) {
      setErreur(messageDe(e));
    } finally {
      setEnCours(false);
    }
  }

  const champ = (nom: Champ, libelle: string, type = "text", obligatoire = false) => (
    <label>
      {libelle}
      {obligatoire && " *"}
      <input name={nom} type={type} defaultValue={patient?.[nom] ?? ""} required={obligatoire} />
    </label>
  );

  return (
    <>
      <h1>{id === undefined ? "Nouveau patient" : "Modifier la fiche"}</h1>
      <form onSubmit={enregistrer} onChange={() => (setDoublons([]), setErreur(""))}>
        <fieldset>
          <legend>Identité</legend>
          {champ("nom", "Nom", "text", true)}
          {champ("nomNaissance", "Nom de naissance")}
          {champ("prenom", "Prénom", "text", true)}
          {champ("dateNaissance", "Date de naissance", "date")}
          <label>
            Sexe
            <select name="sexe" defaultValue={patient?.sexe ?? ""}>
              <option value="">Non précisé</option>
              <option value="F">{sexes.F}</option>
              <option value="M">{sexes.M}</option>
            </select>
          </label>
          {champ("profession", "Profession")}
        </fieldset>
        <fieldset>
          <legend>Coordonnées</legend>
          {champ("ville", "Ville")}
          {champ("telephone", "Téléphone", "tel")}
          {champ("email", "E-mail", "email")}
        </fieldset>
        <fieldset>
          <legend>Antécédents</legend>
          {antecedents.map(([nom, libelle]) => (
            <label className="large" key={nom}>
              {libelle}
              <textarea name={nom} rows={3} defaultValue={patient?.[nom] ?? ""} />
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Antécédents par appareil</legend>
          <SaisieAntecedentsAppareils appareils={appareils} />
        </fieldset>

        {ajoutes.length > 0 && (
          <fieldset>
            <legend>Autres informations</legend>
            <SaisieChamps champs={ajoutes} valeurs={patient?.personnalises} />
          </fieldset>
        )}

        {doublons.length > 0 && (
          <div className="avertissement" role="alert">
            Une fiche existe déjà avec ce nom, ce prénom et cette date de naissance :{" "}
            {doublons
              .map((d) => `${d.prenom} ${d.nom} ${formaterJour(d.dateNaissance)}`.trim())
              .join(", ")}
            . Enregistrez à nouveau pour {id === undefined ? "créer" : "modifier"} quand même cette fiche.
          </div>
        )}
        {erreur && <p role="alert">{erreur}</p>}

        <div className="actions">
          <button className="principal" type="submit" disabled={enCours}>
            {doublons.length > 0 ? "Enregistrer quand même" : "Enregistrer"}
          </button>
          <button
            type="button"
            className="secondaire"
            onClick={() => aller(id === undefined ? { nom: "patients" } : { nom: "patient", id })}
          >
            Annuler
          </button>
        </div>
      </form>
    </>
  );
}
