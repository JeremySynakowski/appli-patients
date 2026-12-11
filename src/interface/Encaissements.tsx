import { useState } from "react";
import { aujourdhui, formaterMontant, modesDeReglement, useDonnee } from "./outils";

/** Le total reçu sur une période, par mode de règlement. Par défaut : le mois en cours. */
export function Encaissements() {
  const [du, setDu] = useState(`${aujourdhui().slice(0, 7)}-01`);
  const [au, setAu] = useState(aujourdhui());
  const { donnee, erreur } = useDonnee(() => window.coeur.encaissements(du, au), [du, au]);

  return (
    <section className="carte">
      <h2>Encaissements</h2>
      <div className="actions">
        <label>
          Du
          <input type="date" name="du" value={du} onChange={(e) => setDu(e.target.value)} />
        </label>
        <label>
          Au
          <input type="date" name="au" value={au} onChange={(e) => setAu(e.target.value)} />
        </label>
      </div>
      {erreur && <p role="alert">{erreur}</p>}
      {!erreur && donnee && (
        <>
          <p>
            Total encaissé : <strong>{formaterMontant(donnee.totalCentimes)}</strong>
          </p>
          <p>
            {Object.entries(modesDeReglement)
              .map(([mode, libelle]) => `${libelle} : ${formaterMontant(donnee.parMode[mode as keyof typeof modesDeReglement])}`)
              .join(" · ")}
          </p>
        </>
      )}
    </section>
  );
}
