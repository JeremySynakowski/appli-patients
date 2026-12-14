import { useNotifier } from "./Notifications";
import { useState, type FormEvent } from "react";
import type { Aller } from "./App";
import type { ModeReglement } from "../coeur";
import { enCentimes, messageDe, modesDeReglement, useDonnee } from "./outils";
import { useSession } from "./Session";

/** Vérification avant d'émettre la facture d'une séance. */
export function Facturer({ seanceId, patientId, aller }: { seanceId: number; patientId: number; aller: Aller }) {
  const notifier = useNotifier();
  const { estAdmin } = useSession();
  const { donnee, erreur: erreurLecture } = useDonnee(
    // Un remplaçant n'a pas accès à la configuration : le cœur refusera s'ils sont vides.
    () => Promise.all([window.coeur.preparerFacture(seanceId), estAdmin ? window.coeur.lirePraticien() : null]),
    [seanceId],
  );
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  /** Un parent lié à qui adresser la facture ; vide : le destinataire proposé. */
  const [parentId, setParentId] = useState("");

  const retour = () => aller({ nom: "patient", id: patientId });

  if (erreurLecture) return <p role="alert">{erreurLecture}</p>;
  if (!donnee) return null;
  const [projet, praticien] = donnee;
  const parent = projet.parents.find((p) => String(p.patientId) === parentId);
  const destinataire = parent ?? projet.destinataire;

  if (praticien && !praticien.nom) {
    return (
      <>
        <h1>Nouvelle facture</h1>
        <p className="encadre">Renseignez d'abord vos informations professionnelles : elles figurent sur chaque facture.</p>
        <div className="actions">
          <button className="principal" onClick={() => aller({ nom: "reglages" })}>
            Ouvrir la configuration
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
    const { montant, adresse, codePostal, ville, reglement } = Object.fromEntries(
      new FormData(evenement.currentTarget),
    ) as Record<string, string>;
    // Un remplaçant ne laisse pas la question en blanc : le choix par défaut n'est pas envoyé.
    if (reglement === undefined) {
      setErreur("Indiquez comment la séance a été réglée, ou qu'elle ne l'est pas encore.");
      return;
    }
    setEnCours(true);
    try {
      const facture = await window.coeur.emettreFacture(seanceId, {
        montantCentimes: enCentimes(montant!),
        adresse: adresse!,
        codePostal: codePostal!,
        ville: ville!,
        destinataireId: parent?.patientId,
        reglement: reglement ? (reglement as ModeReglement) : null,
      });
      notifier(`Facture ${facture.numero} émise`);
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
        {/* Changer de destinataire repart de son adresse : la clé remet les champs à neuf. */}
        <fieldset key={parentId}>
          <legend>Destinataire : {destinataire.nom}</legend>
          {projet.parents.length > 0 && (
            <label className="large">
              Adresser la facture à
              <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
                <option value="">{projet.destinataire.nom}</option>
                {projet.parents.map((p) => (
                  <option key={p.patientId} value={p.patientId}>
                    {p.nom} (parent)
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="large">
            Adresse (facultative)
            <input name="adresse" defaultValue={destinataire.adresse} />
          </label>
          <label>
            Code postal
            <input name="codePostal" defaultValue={destinataire.codePostal} />
          </label>
          <label>
            Ville
            <input name="ville" defaultValue={destinataire.ville} />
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
          <label>
            Règlement
            {/* Un remplaçant dit toujours comment la séance a été réglée, ou qu'elle ne l'est pas encore. */}
            <select name="reglement" defaultValue={estAdmin ? "" : "choisir"}>
              {!estAdmin && (
                <option value="choisir" disabled>
                  Choisir
                </option>
              )}
              <option value="">Pas encore réglée</option>
              {Object.entries(modesDeReglement).map(([valeur, libelle]) => (
                <option key={valeur} value={valeur}>
                  Réglée aujourd'hui · {libelle}
                </option>
              ))}
            </select>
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
