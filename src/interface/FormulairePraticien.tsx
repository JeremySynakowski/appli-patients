import { useState, type FormEvent } from "react";
import type { Praticien } from "../coeur/types";
import { enCentimes, messageDe, useDonnee } from "./outils";

export function FormulairePraticien() {
  const { donnee: praticien, erreur: erreurLecture } = useDonnee(() => window.coeur.lirePraticien(), []);
  const [erreur, setErreur] = useState("");
  const [reussi, setReussi] = useState(false);

  if (erreurLecture) return <p role="alert">{erreurLecture}</p>;
  if (!praticien) return null;

  async function enregistrer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const { tarif, ...saisie } = Object.fromEntries(new FormData(evenement.currentTarget)) as Record<string, string>;
    setErreur("");
    setReussi(false);
    try {
      await window.coeur.enregistrerPraticien({
        ...(saisie as unknown as Praticien),
        tarifCentimes: enCentimes(tarif!),
      });
      setReussi(true);
    } catch (e) {
      setErreur(messageDe(e));
    }
  }

  const champ = (nom: Exclude<keyof Praticien, "tarifCentimes">, libelle: string, obligatoire = true) => (
    <label>
      {libelle}
      <input name={nom} defaultValue={praticien[nom]} required={obligatoire} />
    </label>
  );

  return (
    <form onSubmit={enregistrer} onChange={() => (setErreur(""), setReussi(false))}>
      <section className="carte">
        <h2>Informations professionnelles (sur les factures)</h2>
        <div className="grille-formulaire">
        {champ("nom", "Nom")}
        {champ("adresse", "Adresse")}
        {champ("codePostal", "Code postal")}
        {champ("ville", "Ville")}
        {champ("siret", "SIRET (facultatif)", false)}
        {champ("numeroProfessionnel", "Numéro professionnel (RPPS ou ADELI)")}
        <label>
          Tarif d'une séance (€)
          <input
            name="tarif"
            type="number"
            min="0.01"
            step="0.01"
            required
            defaultValue={praticien.tarifCentimes ? praticien.tarifCentimes / 100 : ""}
          />
        </label>
        {erreur && <p role="alert" className="large">{erreur}</p>}
        {reussi && <p role="status" className="large">Informations enregistrées.</p>}
        <div className="actions large">
          <button className="principal" type="submit">
            Enregistrer les informations
          </button>
        </div>
        </div>
      </section>
    </form>
  );
}
