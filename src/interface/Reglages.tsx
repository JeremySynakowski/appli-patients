import { useState } from "react";
import { Appareils } from "./Appareils";
import type { Aller } from "./App";
import { ChampsPersonnalises } from "./ChampsPersonnalises";
import { ChangerCode } from "./ChangerCode";
import { Comptes } from "./Comptes";
import { FormulairePraticien } from "./FormulairePraticien";
import { Restauration } from "./Restauration";
import { Sauvegarde } from "./Sauvegarde";
import { TypesSeance } from "./TypesSeance";

export function Reglages({ aller, apresSauvegarde }: { aller: Aller; apresSauvegarde: () => void }) {
  const [restauration, setRestauration] = useState(false);

  return (
    <>
      <h1>Configuration</h1>
      <FormulairePraticien />
      <TypesSeance aller={aller} />
      <ChampsPersonnalises aller={aller} />
      <Appareils aller={aller} />
      <Sauvegarde apresSauvegarde={apresSauvegarde} />
      <ChangerCode />
      <Comptes />
      <section className="carte">
        <h2>Restauration</h2>
        {restauration ? (
          <Restauration annuler={() => setRestauration(false)} />
        ) : (
          <>
            <p>Remplacer les données de ce PC par celles d'une sauvegarde.</p>
            <button className="secondaire" onClick={() => setRestauration(true)}>
              Restaurer une sauvegarde…
            </button>
          </>
        )}
      </section>
    </>
  );
}
