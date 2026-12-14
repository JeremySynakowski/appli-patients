import type { AntecedentAppareil, SaisieAntecedentsAppareils } from "../coeur/types";

/** Ce que le formulaire contient pour ces appareils : la case et le commentaire de chacun. */
export function lireAntecedentsAppareils(
  appareils: AntecedentAppareil[],
  formulaire: FormData,
): SaisieAntecedentsAppareils {
  return Object.fromEntries(
    appareils.map((a) => [
      a.appareilId,
      { coche: formulaire.has(`appareil-coche-${a.appareilId}`), note: String(formulaire.get(`appareil-note-${a.appareilId}`) ?? "") },
    ]),
  );
}

/** Les antécédents par appareil : une case pour chacun, et un commentaire. */
export function SaisieAntecedentsAppareils({ appareils }: { appareils: AntecedentAppareil[] }) {
  return (
    <div className="large antecedents-appareils">
      <p className="discrete">Cochez les appareils concernés et ajoutez un commentaire si besoin.</p>
      {appareils.map((a) => (
        <div className="ligne-appareil" key={a.appareilId}>
          <label className="case">
            <input name={`appareil-coche-${a.appareilId}`} type="checkbox" defaultChecked={a.coche} />
            {a.appareil}
          </label>
          <input
            name={`appareil-note-${a.appareilId}`}
            aria-label={`Commentaire : ${a.appareil}`}
            placeholder="Commentaire"
            defaultValue={a.note}
          />
        </div>
      ))}
    </div>
  );
}
