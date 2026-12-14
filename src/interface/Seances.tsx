import { useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type { Appareil, Champ, ModeReglement, SaisieSeance, Seance, TypeSeance } from "../coeur/types";
import type { Aller } from "./App";
import { Panneau } from "./Composants";
import { CourbeEva } from "./CourbeEva";
import { EchelleEva } from "./EchelleEva";
import { useNotifier } from "./Notifications";
import { aujourdhui, formaterJour, messageDe, modesDeReglement, useDonnee } from "./outils";
import { champsVisibles, formaterValeur, lireSaisie, SaisieChamps } from "./Personnalises";
import { useSession } from "./Session";

function FormulaireSeance({
  patientId,
  seance,
  appareils,
  types,
  champs,
  enregistrer,
  annuler,
  personnaliser,
}: {
  patientId: number;
  seance?: Seance;
  appareils: Appareil[];
  types: TypeSeance[];
  champs: Champ[];
  enregistrer: (saisie: SaisieSeance) => Promise<void>;
  annuler: () => void;
  /** Ouvre le modèle de séance du type donné ; absent pour un remplaçant. */
  personnaliser?: (typeId: number) => void;
}) {
  const [erreur, setErreur] = useState("");
  const saisi = useRef(false);
  const [enCours, setEnCours] = useState(false);
  const [typeId, setTypeId] = useState(String(seance?.typeId ?? ""));
  const duType = typeId ? champsVisibles(champs, Number(typeId)) : [];
  /** Un appareil masqué reste visible là où il a déjà été noté. */
  const proposes = appareils.filter((a) => !a.masque || seance?.bilan.some((l) => l.appareilId === a.id));
  const formulaire = useRef<HTMLFormElement>(null);
  const [compteRendu, setCompteRendu] = useState(seance?.compteRendu ?? "");
  /** Le dernier texte venu du modèle : tant que le compte rendu est encore celui-là, il n'a pas été saisi. */
  const dernierModele = useRef("");
  const modele = types.find((t) => t.id === Number(typeId))?.modele ?? "";

  /** Le modèle du type, pour la date et les champs actuellement saisis ; "" sans type. */
  async function lireModele(type: string): Promise<string> {
    if (!type) return "";
    const saisi = new FormData(formulaire.current!);
    return window.coeur.preremplirCompteRendu(
      Number(type),
      patientId,
      String(saisi.get("date")),
      lireSaisie(champsVisibles(champs, Number(type)), saisi),
    );
  }

  /** À la création, le compte rendu part du modèle du type, sans jamais écraser un texte saisi. */
  async function changerType(type: string) {
    setTypeId(type);
    if (seance) return;
    try {
      const texte = await lireModele(type);
      setCompteRendu((courant) => (courant === "" || courant === dernierModele.current ? texte : courant));
      dernierModele.current = texte;
    } catch (e) {
      setErreur(messageDe(e));
    }
  }

  /** À la demande : remplace un texte vide ou encore celui du modèle, sinon s'ajoute à la suite. */
  async function insererModele() {
    try {
      const texte = await lireModele(typeId);
      setCompteRendu((courant) =>
        courant === "" || courant === dernierModele.current ? texte : `${courant}\n\n${texte}`,
      );
      dernierModele.current = texte;
    } catch (e) {
      setErreur(messageDe(e));
    }
  }

  async function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const formulaire = new FormData(evenement.currentTarget);
    const valeurs = Object.fromEntries(formulaire) as Record<string, string>;
    const nombre = (valeur?: string) => (valeur ? Number(valeur) : null);
    const saisie = {
      ...valeurs,
      typeId: nombre(valeurs.typeId),
      evaAvant: nombre(valeurs.evaAvant),
      evaApres: nombre(valeurs.evaApres),
      importante: "importante" in valeurs,
      personnalises: lireSaisie(duType, formulaire),
      bilan: Object.fromEntries(
        proposes.map((a) => [
          a.id,
          {
            coche: formulaire.has(`bilan-coche-${a.id}`),
            note: String(formulaire.get(`bilan-note-${a.id}`) ?? ""),
            alerte: formulaire.has(`bilan-alerte-${a.id}`),
          },
        ]),
      ),
    } as unknown as SaisieSeance;
    setEnCours(true);
    try {
      await enregistrer(saisie);
    } catch (e) {
      setErreur(messageDe(e));
      setEnCours(false);
    }
  }

  return (
    <form
      ref={formulaire}
      onSubmit={envoyer}
      onChange={() => setErreur("")}
      onInput={() => (saisi.current = true)}
      onKeyDown={(e) => {
        // Enregistrer sans quitter le clavier.
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          formulaire.current?.requestSubmit();
        }
      }}
    >
      <fieldset>
        <legend>{seance ? "Modifier la séance" : "Nouvelle séance"}</legend>
        <label>
          Date *
          <input name="date" type="date" required defaultValue={seance?.date ?? aujourdhui()} />
        </label>
        <label>
          Heure
          <input name="heure" type="time" defaultValue={seance?.heure ?? ""} />
        </label>
        <label>
          Type de consultation
          <select name="typeId" value={typeId} onChange={(e) => void changerType(e.target.value)}>
            <option value="">Sans type</option>
            {types
              .filter((t) => t.actif || t.id === seance?.typeId)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nom}
                </option>
              ))}
          </select>
        </label>
        <label className="large">
          Motif *
          <input name="motif" required autoFocus defaultValue={seance?.motif ?? ""} />
        </label>
        <EchelleEva nom="evaAvant" libelle="Douleur avant (EVA)" defaut={seance?.evaAvant ?? null} />
        <EchelleEva nom="evaApres" libelle="Douleur après (EVA)" defaut={seance?.evaApres ?? null} />
        <label className="case large">
          <input name="importante" type="checkbox" defaultChecked={seance?.importante} />
          Séance importante
        </label>
        <SaisieChamps key={typeId} champs={duType} valeurs={seance?.personnalises} />
        <details className="large bilan" open={Boolean(seance?.bilan.length)}>
          <summary>Bilan par appareil</summary>
          {proposes.map((a) => {
            const ligne = seance?.bilan.find((l) => l.appareilId === a.id);
            return (
              <div className="ligne-bilan" key={a.id}>
                <label className="case">
                  <input name={`bilan-coche-${a.id}`} type="checkbox" defaultChecked={ligne?.coche} />
                  {a.nom}
                </label>
                <input
                  name={`bilan-note-${a.id}`}
                  aria-label={`Note : ${a.nom}`}
                  placeholder="Note"
                  defaultValue={ligne?.note ?? ""}
                />
                <label className="case">
                  <input name={`bilan-alerte-${a.id}`} type="checkbox" defaultChecked={ligne?.alerte} />
                  Alerte
                </label>
              </div>
            );
          })}
        </details>
        <label className="large">
          Compte rendu
          <textarea
            name="compteRendu"
            rows={8}
            value={compteRendu}
            onChange={(e) => setCompteRendu(e.target.value)}
          />
        </label>
        {modele && (
          <p className="large">
            <button className="lien" type="button" onClick={() => void insererModele()}>
              Insérer le modèle « {types.find((t) => t.id === Number(typeId))?.nom} »
            </button>
          </p>
        )}
        {erreur && <p role="alert">{erreur}</p>}
        <div className="actions large">
          <button className="principal" type="submit" disabled={enCours}>
            Enregistrer la séance
          </button>
          <button className="secondaire" type="button" onClick={annuler}>
            Annuler
          </button>
          {personnaliser && typeId && (
            <button
              className="lien"
              type="button"
              onClick={() => {
                if (saisi.current && !window.confirm("Quitter la saisie ? Ce qui est saisi sera perdu.")) return;
                personnaliser(Number(typeId));
              }}
            >
              Personnaliser cette séance
            </button>
          )}
          <small className="astuce">Ctrl + Entrée pour enregistrer</small>
        </div>
      </fieldset>
    </form>
  );
}

const eva = (valeur: number | null) => (valeur === null ? "—" : `${valeur}/10`);

/** La séance en cours de saisie : "nouvelle", l'identifiant d'une séance, ou aucune. */
export type Saisie = "nouvelle" | number | undefined;

/** Les séances par année, dans l'ordre reçu : la plus récente d'abord. */
function parAnnee(seances: Seance[]): Array<[string, Seance[]]> {
  const annees = new Map<string, Seance[]>();
  for (const seance of seances) {
    const annee = seance.date.slice(0, 4);
    annees.set(annee, [...(annees.get(annee) ?? []), seance]);
  }
  return [...annees];
}

interface Props {
  patientId: number;
  aller: Aller;
  saisie: Saisie;
  setSaisie: Dispatch<SetStateAction<Saisie>>;
  /** Appelé quand l'historique change : la fiche relit ses alertes. */
  apres: () => void;
}

export function Seances({ patientId, aller, saisie, setSaisie, apres }: Props) {
  const notifier = useNotifier();
  const [version, setVersion] = useState(0);
  const { compte, estAdmin } = useSession();
  const [aSupprimer, setASupprimer] = useState<number>();
  const [erreurSuppression, setErreurSuppression] = useState("");
  /** La séance dont on choisit le mode de règlement, pour la facturer et l'encaisser d'un geste. */
  const [aEncaisser, setAEncaisser] = useState<number>();
  const [erreurEncaissement, setErreurEncaissement] = useState("");
  const { donnee, erreur } = useDonnee(
    () =>
      Promise.all([
        window.coeur.listerSeances(patientId),
        window.coeur.facturesDesSeances(patientId),
        window.coeur.listerTypesSeance(),
        window.coeur.listerChamps(),
        window.coeur.listerAppareils(),
      ]),
    [patientId, version],
  );
  const [seances, factures, types = [], champs = [], appareils = []] = donnee ?? [];

  function terminer() {
    setSaisie(undefined);
    setVersion((v) => v + 1);
    apres();
  }

  function demanderSuppression(id: number | undefined) {
    setErreurSuppression("");
    setASupprimer(id);
  }

  async function supprimer(id: number) {
    setErreurSuppression("");
    try {
      await window.coeur.supprimerSeance(id);
      setASupprimer(undefined);
      // Recharger sans fermer une saisie en cours sur une autre séance.
      setSaisie((courante) => (courante === id ? undefined : courante));
      setVersion((v) => v + 1);
      apres();
    } catch (e) {
      setErreurSuppression(messageDe(e));
    }
  }

  async function facturerEtEncaisser(seanceId: number, mode: ModeReglement) {
    setErreurEncaissement("");
    try {
      const facture = await window.coeur.facturerEtEncaisser(seanceId, mode);
      aller({ nom: "facture", id: facture.id });
    } catch (e) {
      setErreurEncaissement(messageDe(e));
    }
  }

  function ligne(seance: Seance) {
    const facture = factures?.find((f) => f.seanceId === seance.id);
    const modifiable = estAdmin || seance.praticienId === compte.id;
    return (
      <details className={seance.importante ? "seance importante" : "seance"} key={seance.id}>
        <summary>
          {seance.importante && <strong>★ Importante · </strong>}
          {[formaterJour(seance.date), seance.heure.replace(":", " h "), seance.typeNom, seance.motif]
            .filter(Boolean)
            .join(" · ")}
        </summary>
        {seance.praticienId !== compte.id && <p>Séance faite par {seance.praticienNom}</p>}
        {(seance.evaAvant !== null || seance.evaApres !== null) && (
          <p>
            EVA avant : {eva(seance.evaAvant)} · après : {eva(seance.evaApres)}
          </p>
        )}
        {champsVisibles(champs, seance.typeId)
          .filter((c) => seance.typeId !== null && seance.personnalises[c.id])
          .map((c) => (
            <p className="texte-libre" key={c.id}>
              <strong>{c.libelle} :</strong> {formaterValeur(c, seance.personnalises[c.id])}
            </p>
          ))}
        {seance.bilan.length > 0 && (
          <div>
            <strong>Bilan par appareil</strong>
            <ul>
              {seance.bilan.map((l) => (
                <li key={l.appareilId}>
                  {appareils.find((a) => a.id === l.appareilId)?.nom}
                  {l.coche && " ✓"}
                  {l.alerte && <strong> · Alerte</strong>}
                  {l.note && ` : ${l.note}`}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="texte-libre">{seance.compteRendu || "Pas de compte rendu."}</p>
        {/* Ouvert à tous : un remplaçant lit et remet aussi les comptes rendus des autres. */}
        {seance.compteRendu && (
          <p>
            <button className="lien" onClick={() => aller({ nom: "compteRendu", seanceId: seance.id, patientId })}>
              Compte rendu en PDF
            </button>
          </p>
        )}
        {aSupprimer === seance.id ? (
          <div className="actions" role="alert">
            <span>Supprimer définitivement cette séance ?</span>
            <button className="principal" onClick={() => supprimer(seance.id)}>
              Oui, supprimer
            </button>
            <button className="secondaire" onClick={() => demanderSuppression(undefined)}>
              Non
            </button>
          </div>
        ) : (
          // Une seule saisie à la fois, pour ne pas perdre un compte rendu en cours.
          saisie === undefined &&
          modifiable && (
            <div className="actions">
              {facture ? (
                <button className="lien" onClick={() => aller({ nom: "facture", id: facture.id })}>
                  Facture {facture.numero}
                </button>
              ) : (
                <button
                  className="secondaire"
                  onClick={() => aller({ nom: "facturer", seanceId: seance.id, patientId })}
                >
                  Facturer
                </button>
              )}
              {/* Le règlement est réservé au titulaire : lui seul peut facturer et encaisser. */}
              {!facture && estAdmin && aEncaisser !== seance.id && (
                <button
                  className="secondaire"
                  onClick={() => {
                    setErreurEncaissement("");
                    setAEncaisser(seance.id);
                  }}
                >
                  Facturer et encaisser
                </button>
              )}
              {!facture && estAdmin && aEncaisser === seance.id && (
                <span className="actions" role="group" aria-label="Mode de règlement">
                  Facturer au tarif proposé et encaisser aujourd'hui, par :
                  {Object.entries(modesDeReglement).map(([mode, libelle]) => (
                    <button
                      key={mode}
                      className="principal"
                      onClick={() => facturerEtEncaisser(seance.id, mode as ModeReglement)}
                    >
                      {libelle}
                    </button>
                  ))}
                  <button className="secondaire" onClick={() => setAEncaisser(undefined)}>
                    Annuler
                  </button>
                </span>
              )}
              <button className="lien" onClick={() => setSaisie(seance.id)}>
                Modifier
              </button>
              {!facture && (
                <button className="lien" onClick={() => demanderSuppression(seance.id)}>
                  Supprimer
                </button>
              )}
            </div>
          )
        )}
      </details>
    );
  }

  const personnaliser = estAdmin
    ? (typeId: number) => aller({ nom: "personnaliser", cible: typeId, retour: { nom: "patient", id: patientId } })
    : undefined;

  return (
    <section className="seances" id="panneau-seances" role="tabpanel" aria-labelledby="onglet-seances">
      {erreur && <p role="alert">{erreur}</p>}
      {erreurSuppression && <p role="alert">{erreurSuppression}</p>}
      {erreurEncaissement && <p role="alert">{erreurEncaissement}</p>}
      {/* Attendre les types : le choix ne doit pas changer sous la saisie. */}
      {donnee && saisie === "nouvelle" && (
        <Panneau titre="Nouvelle séance" fermer={() => setSaisie(undefined)}>
          {(fermer) => (
            <FormulaireSeance
              patientId={patientId}
              appareils={appareils}
              types={types}
              champs={champs}
              annuler={fermer}
              personnaliser={personnaliser}
              enregistrer={async (s) => {
                await window.coeur.creerSeance(patientId, s);
                terminer();
                notifier("Séance enregistrée");
              }}
            />
          )}
        </Panneau>
      )}
      {donnee && typeof saisie === "number" && seances?.some((s) => s.id === saisie) && (
        <Panneau titre="Modifier la séance" fermer={() => setSaisie(undefined)}>
          {(fermer) => (
            <FormulaireSeance
              patientId={patientId}
              appareils={appareils}
              seance={seances.find((s) => s.id === saisie)}
              types={types}
              champs={champs}
              annuler={fermer}
              personnaliser={personnaliser}
              enregistrer={async (s) => {
                await window.coeur.modifierSeance(saisie, s);
                terminer();
                notifier("Séance modifiée");
              }}
            />
          )}
        </Panneau>
      )}
      {seances?.length === 0 && saisie === undefined && <p>Aucune séance pour le moment.</p>}
      <CourbeEva seances={seances ?? []} />
      {parAnnee(seances ?? []).map(([annee, deLAnnee]) => (
        <details className="carte annee" key={annee} open={annee === aujourdhui().slice(0, 4)}>
          <summary>
            <h3>
              {annee} · {deLAnnee.length} séance{deLAnnee.length > 1 ? "s" : ""}
            </h3>
          </summary>
          {deLAnnee.map(ligne)}
        </details>
      ))}
    </section>
  );
}
