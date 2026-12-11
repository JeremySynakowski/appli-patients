import { useState, type FormEvent } from "react";
import type { Aller } from "./App";
import { enCentimes, messageDe, useDonnee } from "./outils";

/** Vérification avant d'émettre la facture d'une séance. */
export function Facturer({ seanceId, patientId, aller }: { seanceId: number; patientId: number; aller: Aller }) {
  const { donnee, erreur: erreurLecture } = useDonnee(
    () => Promise.all([window.coeur.preparerFacture(seanceId), window.coeur.lirePraticien()]),
    [seanceId],
  );
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  const retour = () => aller({ nom: "patient", id: patientId });

  if (erreurLecture) return <p role="alert">{erreurLecture}</p>;
  if (!donnee) return null;
  const [projet, praticien] = donnee;

  if (!praticien.nom) {
    return (
      <>
        <h1>Nouvelle facture</h1>
        <p className="encadre">Renseignez d'abord vos informations professionnelles : elles figurent sur chaque facture.</p>
        <div className="actions">
          <button className="principal" onClick={() => aller({ nom: "reglages" })}>
            Ouvrir les réglages
          </button>
          <button className="secondaire" onClick={retour}>
            Annuler
          </button>
        </div>
      </>
    );
  }

  async function emettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const { montant, adresse, codePostal, ville } = Object.fromEntries(
      new FormData(evenement.currentTarget),
    ) as Record<string, string>;
    setEnCours(true);
    try {
      const facture = await window.coeur.emettreFacture(seanceId, {
        montantCentimes: enCentimes(montant!),
        adresse: adresse!,
        codePostal: codePostal!,
        ville: ville!,
      });
      aller({ nom: "facture", id: facture.id });
    } catch (e) {
      setErreur(messageDe(e));
      setEnCours(false);
    }
  }

  return (
    <>
      <h1>Nouvelle facture</h1>
      <form onSubmit={emettre} onChange={() => setErreur("")}>
        <fieldset>
          <legend>Destinataire : {projet.destinataire.nom}</legend>
          <label className="large">
            Adresse
            <input name="adresse" required defaultValue={projet.destinataire.adresse} />
          </label>
          <label>
            Code postal
            <input name="codePostal" required defaultValue={projet.destinataire.codePostal} />
          </label>
          <label>
            Ville
            <input name="ville" required defaultValue={projet.destinataire.ville} />
          </label>
        </fieldset>
        <fieldset>
          <legend>{projet.libelle}</legend>
          <label>
            Montant (€)
            <input
              name="montant"
              type="number"
              min="0.01"
              step="0.01"
              required
              defaultValue={projet.montantCentimes / 100}
            />
          </label>
        </fieldset>
        <p>Vérifiez bien : une facture émise ne peut plus être modifiée.</p>
        {erreur && <p role="alert">{erreur}</p>}
        <div className="actions">
          <button className="principal" type="submit" disabled={enCours}>
            Émettre la facture
          </button>
          <button className="secondaire" type="button" onClick={retour}>
            Annuler
          </button>
        </div>
      </form>
    </>
  );
}
