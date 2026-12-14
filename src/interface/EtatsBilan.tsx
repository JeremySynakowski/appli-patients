import { useState } from "react";
import type { Appareil, LigneBilan, SaisieBilan } from "../coeur/types";

type Etat = "non_examine" | "ras" | "a_noter";
export interface LigneSaisie {
  etat: Etat;
  note: string;
  alerte: boolean;
}

const etats: Array<{ id: Etat; libelle: string }> = [
  { id: "non_examine", libelle: "Non examiné" },
  { id: "ras", libelle: "RAS" },
  { id: "a_noter", libelle: "À noter" },
];

/** L'état de départ d'un appareil : une ancienne case cochée, une note ou une alerte valent « à noter ». */
export function etatInitial(ligne?: LigneBilan): LigneSaisie {
  if (!ligne) return { etat: "non_examine", note: "", alerte: false };
  if (ligne.ras) return { etat: "ras", note: "", alerte: false };
  return { etat: "a_noter", note: ligne.note, alerte: ligne.alerte };
}

/** Ce que le cœur attend : « à noter » garde la case cochée pour tenir sans note ni alerte. */
export function versSaisie(lignes: Record<number, LigneSaisie>): SaisieBilan {
  return Object.fromEntries(
    Object.entries(lignes).map(([id, l]) => [
      id,
      l.etat === "ras"
        ? { ras: true }
        : l.etat === "a_noter"
          ? { coche: true, note: l.note, alerte: l.alerte }
          : {},
    ]),
  );
}

/** Le bilan d'une séance : un choix à trois états par appareil, et la note là où il y a quelque chose à noter. */
export function EtatsBilan({
  appareils,
  depart,
  changer,
  personnaliser,
}: {
  appareils: Appareil[];
  depart: Record<number, LigneSaisie>;
  changer: (lignes: Record<number, LigneSaisie>) => void;
  /** Ouvre la personnalisation de la liste ; absent pour un remplaçant. */
  personnaliser?: () => void;
}) {
  const [lignes, setLignes] = useState(depart);
  const maj = (suivantes: Record<number, LigneSaisie>) => {
    setLignes(suivantes);
    changer(suivantes);
  };
  const regler = (id: number, partie: Partial<LigneSaisie>) => maj({ ...lignes, [id]: { ...lignes[id]!, ...partie } });
  const nonExamines = appareils.filter((a) => lignes[a.id]!.etat === "non_examine");

  return (
    <div className="bilan-saisie">
      <p className="discrete">
        Pour chaque appareil : « RAS » si rien à signaler, « À noter » pour écrire une note et, si besoin, laisser une
        alerte sur la fiche du patient jusqu'à ce que vous la leviez. Un appareil « Non examiné » n'est pas gardé.
      </p>
      <div className="actions">
        <button
          className="secondaire"
          type="button"
          disabled={nonExamines.length === 0}
          onClick={() =>
            maj(
              Object.fromEntries(
                Object.entries(lignes).map(([id, l]) => [id, l.etat === "non_examine" ? { ...l, etat: "ras" as const } : l]),
              ),
            )
          }
        >
          Tout marquer RAS
        </button>
        {personnaliser && (
          <button className="lien" type="button" onClick={personnaliser}>
            Personnaliser la liste des appareils
          </button>
        )}
      </div>
      {appareils.map((a) => {
        const l = lignes[a.id]!;
        return (
          <div className="ligne-bilan" key={a.id}>
            <span id={`appareil-${a.id}`} className="nom-appareil">
              {a.nom}
            </span>
            <div className="trois-etats" role="radiogroup" aria-labelledby={`appareil-${a.id}`}>
              {etats.map((e) => (
                <label key={e.id} className={l.etat === e.id ? `choisi ${e.id}` : undefined}>
                  <input
                    type="radio"
                    name={`etat-${a.id}`}
                    checked={l.etat === e.id}
                    onChange={() => regler(a.id, { etat: e.id })}
                  />
                  {e.libelle}
                </label>
              ))}
            </div>
            {l.etat === "a_noter" && (
              <div className="note-bilan">
                <input
                  aria-label={`Note : ${a.nom}`}
                  placeholder="Note"
                  value={l.note}
                  onChange={(e) => regler(a.id, { note: e.target.value })}
                />
                <label className="case">
                  <input type="checkbox" checked={l.alerte} onChange={(e) => regler(a.id, { alerte: e.target.checked })} />
                  Alerte
                </label>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
