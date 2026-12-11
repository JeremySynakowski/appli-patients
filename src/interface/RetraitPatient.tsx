import { useState, type FormEvent } from "react";
import type { Patient } from "../coeur";
import type { Aller } from "./App";
import { messageDe } from "./outils";

/** Au bas de la fiche : archiver, réactiver ou supprimer définitivement. */
export function RetraitPatient({ patient, aller, apres }: { patient: Patient; aller: Aller; apres(): void }) {
  const [suppression, setSuppression] = useState(false);
  const [echec, setEchec] = useState("");

  async function executer(action: () => Promise<void>) {
    setEchec("");
    try {
      await action();
    } catch (e) {
      setEchec(messageDe(e));
    }
  }

  const archiver = () =>
    executer(async () => {
      await window.coeur.archiverPatient(patient.id);
      apres();
    });
  const reactiver = () =>
    executer(async () => {
      await window.coeur.reactiverPatient(patient.id);
      apres();
    });

  function supprimer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const confirmation = String(new FormData(evenement.currentTarget).get("confirmation"));
    void executer(async () => {
      await window.coeur.supprimerPatient(patient.id, confirmation);
      aller({ nom: "patients" });
    });
  }

  return (
    <section className="retrait">
      <div className="actions">
        {patient.archive ? (
          <button className="secondaire" onClick={reactiver}>
            Réactiver le patient
          </button>
        ) : (
          <button className="secondaire" onClick={archiver}>
            Archiver le patient
          </button>
        )}
        {!suppression && (
          <button className="lien" onClick={() => setSuppression(true)}>
            Supprimer définitivement
          </button>
        )}
      </div>
      {suppression && (
        <form className="avertissement" onSubmit={supprimer}>
          <p>
            La fiche, les antécédents et les séances de {patient.prenom} {patient.nom} seront effacés. C'est
            irréversible. Les factures déjà émises sont conservées.
          </p>
          <label>
            Pour confirmer, saisissez son nom : {patient.nom}
            <input name="confirmation" autoComplete="off" required />
          </label>
          <div className="actions">
            <button className="principal">Supprimer définitivement ce patient</button>
            <button type="button" className="secondaire" onClick={() => (setSuppression(false), setEchec(""))}>
              Annuler
            </button>
          </div>
        </form>
      )}
      {echec && <p role="alert">{echec}</p>}
    </section>
  );
}
