import { douzeMois, periodeDe, raccourcis, type Raccourci } from "./periodes";

export type ChoixPeriode = Raccourci | typeof douzeMois | "Personnalisé";

export interface Periode {
  choix: ChoixPeriode;
  du: string;
  au: string;
}

/** La période de départ d'un écran : un raccourci, calculé depuis le jour de ce poste. */
export const periodeInitiale = (choix: Raccourci | typeof douzeMois): Periode => ({ choix, ...periodeDe(choix) });

/** Un seul sélecteur compact, partagé par la compta et les statistiques : un raccourci, ou deux dates. */
export function SelecteurPeriode({
  periode,
  changer,
  avecDouzeMois = false,
}: {
  periode: Periode;
  changer: (periode: Periode) => void;
  avecDouzeMois?: boolean;
}) {
  const noms: ChoixPeriode[] = [...(avecDouzeMois ? [douzeMois as ChoixPeriode] : []), ...raccourcis.map(([nom]): ChoixPeriode => nom), "Personnalisé"];
  return (
    <div className="actions periodes">
      <label>
        Période
        <select
          value={periode.choix}
          onChange={(e) => {
            const choix = e.target.value as ChoixPeriode;
            changer(choix === "Personnalisé" ? { ...periode, choix } : periodeInitiale(choix));
          }}
        >
          {noms.map((nom) => (
            <option key={nom}>{nom}</option>
          ))}
        </select>
      </label>
      <label>
        Du
        <input
          type="date"
          value={periode.du}
          onChange={(e) => changer({ choix: "Personnalisé", du: e.target.value, au: periode.au })}
        />
      </label>
      <label>
        Au
        <input
          type="date"
          value={periode.au}
          onChange={(e) => changer({ choix: "Personnalisé", du: periode.du, au: e.target.value })}
        />
      </label>
    </div>
  );
}
