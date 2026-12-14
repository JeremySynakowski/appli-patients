import { useNotifier } from "./Notifications";
import { useState, type FormEvent } from "react";
import type { Facture, ModeReglement } from "../coeur";
import { aujourdhui, formaterJour, messageDe, modesDeReglement } from "./outils";

/** Le paiement d'une facture : ce qui a été noté, ou de quoi le noter. */
export function Reglement({ facture, apres }: { facture: Facture; apres(): void }) {
  const notifier = useNotifier();
  const [echec, setEchec] = useState("");
  const { reglement } = facture;

  if (reglement) {
    return (
      <p className="encadre non-imprime">
        Réglée le {formaterJour(reglement.date)} · {modesDeReglement[reglement.mode]}
      </p>
    );
  }
  if (facture.annule || facture.annuleePar) return null;

  async function enregistrer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setEchec("");
    const saisie = new FormData(evenement.currentTarget);
    try {
      await window.coeur.enregistrerReglement(facture.id, {
        date: String(saisie.get("date")),
        mode: String(saisie.get("mode")) as ModeReglement,
      });
      notifier("Règlement enregistré");
      apres();
    } catch (e) {
      setEchec(messageDe(e));
    }
  }

  return (
    <form className="actions non-imprime" onSubmit={enregistrer}>
      <strong>En attente de règlement</strong>
      <label>
        Date
        <input type="date" name="date" defaultValue={aujourdhui()} max={aujourdhui()} required />
      </label>
      <label>
        Mode
        <select name="mode" defaultValue="" required>
          <option value="" disabled>
            Choisir
          </option>
          {Object.entries(modesDeReglement).map(([valeur, libelle]) => (
            <option key={valeur} value={valeur}>
              {libelle}
            </option>
          ))}
        </select>
      </label>
      <button className="principal">Enregistrer le règlement</button>
      {echec && <p role="alert">{echec}</p>}
    </form>
  );
}
