import { useState, type FormEvent } from "react";
import { formaterInstant, messageDe, useDonnee } from "./outils";

/** Après une restauration : choisir le prochain numéro de facture avant de pouvoir facturer. */
export function VerificationNumerotation({ cles }: { cles: unknown[] }) {
  const [confirmee, setConfirmee] = useState(false);
  const [erreur, setErreur] = useState("");
  const { donnee } = useDonnee(() => window.coeur.verificationNumerotation(), [...cles, confirmee]);
  if (!donnee || confirmee) return null;
  const numero = (rang: number) => `${donnee.annee}-${String(rang).padStart(4, "0")}`;

  async function confirmer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const { rang } = Object.fromEntries(new FormData(evenement.currentTarget)) as Record<string, string>;
    try {
      await window.coeur.confirmerNumerotation(Number(rang));
      setConfirmee(true);
    } catch (e) {
      setErreur(messageDe(e));
    }
  }

  return (
    <form className="avertissement" onSubmit={confirmer}>
      <p>
        <strong>Sauvegarde du {formaterInstant(donnee.dateSauvegarde)} restaurée.</strong> Si vous avez remis
        des factures après cette date, leurs numéros ne doivent pas être réutilisés. D'après les données
        restaurées, la prochaine serait la {numero(donnee.rangPropose)}.
      </p>
      <label className="rang">
        Numéro de la prochaine facture (après {donnee.annee}-)
        <input name="rang" type="number" min={donnee.rangPropose} step="1" required defaultValue={donnee.rangPropose} />
      </label>
      {erreur && <p role="alert">{erreur}</p>}
      <button className="principal" type="submit">
        Confirmer
      </button>
    </form>
  );
}
