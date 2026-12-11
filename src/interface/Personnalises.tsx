import type { Champ, ValeursChamps } from "../coeur/types";
import { formaterJour } from "./outils";

/** Les champs affichés sur la fiche patient (`typeId` nul) ou sur les séances d'un type. */
export const champsVisibles = (champs: Champ[], typeId: number | null) =>
  champs.filter((c) => c.typeId === typeId && !c.masque);

export function formaterValeur({ nature }: Champ, valeur = ""): string {
  if (!valeur) return "—";
  if (nature === "case") return "Oui";
  if (nature === "date") return formaterJour(valeur);
  if (nature === "nombre") return valeur.replace(".", ",");
  return valeur;
}

/** Ce que le formulaire contient pour ces champs ; une chaîne vide efface la valeur. */
export function lireSaisie(champs: Champ[], formulaire: FormData): ValeursChamps {
  return Object.fromEntries(champs.map((c) => [c.id, String(formulaire.get(`champ-${c.id}`) ?? "")]));
}

export function SaisieChamps({ champs, valeurs = {} }: { champs: Champ[]; valeurs?: ValeursChamps }) {
  return champs.map((champ) => {
    const nom = `champ-${champ.id}`;
    const valeur = valeurs[champ.id] ?? "";
    if (champ.nature === "case") {
      return (
        <label className="case large" key={champ.id}>
          <input name={nom} type="checkbox" value="oui" defaultChecked={valeur === "oui"} />
          {champ.libelle}
        </label>
      );
    }
    return (
      <label className={champ.nature === "texte_long" ? "large" : undefined} key={champ.id}>
        {champ.libelle}
        {champ.nature === "texte_long" ? (
          <textarea name={nom} rows={3} defaultValue={valeur} />
        ) : champ.nature === "liste" ? (
          <select name={nom} defaultValue={valeur}>
            <option value="">—</option>
            {/* Une valeur retirée de la liste reste proposée à la fiche qui la porte. */}
            {[...champ.choix, ...(valeur && !champ.choix.includes(valeur) ? [valeur] : [])].map((choix) => (
              <option key={choix}>{choix}</option>
            ))}
          </select>
        ) : (
          <input
            name={nom}
            type={champ.nature === "nombre" ? "number" : champ.nature === "date" ? "date" : "text"}
            step={champ.nature === "nombre" ? "any" : undefined}
            defaultValue={valeur}
          />
        )}
      </label>
    );
  });
}
