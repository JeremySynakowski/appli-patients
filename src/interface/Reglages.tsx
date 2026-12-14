import { useState } from "react";
import { Appareils } from "./Appareils";
import type { Aller } from "./App";
import { ChampsPersonnalises } from "./ChampsPersonnalises";
import { ChangerCode } from "./ChangerCode";
import { Comptes } from "./Comptes";
import { Onglets } from "./Composants";
import { FormulairePraticien } from "./FormulairePraticien";
import { Restauration } from "./Restauration";
import { Sauvegarde } from "./Sauvegarde";
import { TypesSeance } from "./TypesSeance";

type Onglet = "cabinet" | "consultation" | "comptes" | "sauvegarde";

const onglets: Array<{ id: Onglet; libelle: string }> = [
  { id: "cabinet", libelle: "Cabinet" },
  { id: "consultation", libelle: "Consultation" },
  { id: "comptes", libelle: "Comptes" },
  { id: "sauvegarde", libelle: "Sauvegarde" },
];

export function Reglages({ aller, apresSauvegarde }: { aller: Aller; apresSauvegarde: () => void }) {
  const [onglet, setOnglet] = useState<Onglet>("cabinet");
  const [restauration, setRestauration] = useState(false);

  return (
    <>
      <h1>Configuration</h1>
      <Onglets onglets={onglets} actif={onglet} choisir={setOnglet} />
      <div id={`panneau-${onglet}`} role="tabpanel" aria-labelledby={`onglet-${onglet}`}>
        {onglet === "cabinet" && <FormulairePraticien />}
        {onglet === "consultation" && (
          <>
            <TypesSeance aller={aller} />
            <ChampsPersonnalises aller={aller} />
            <Appareils aller={aller} />
          </>
        )}
        {onglet === "comptes" && (
          <>
            <Comptes />
            <ChangerCode />
          </>
        )}
        {onglet === "sauvegarde" && (
          <>
            <Sauvegarde apresSauvegarde={apresSauvegarde} />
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
        )}
      </div>
    </>
  );
}
