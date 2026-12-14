import { useState, type FormEvent } from "react";
import type { Appareil, Champ, NatureChamp, TypeSeance } from "../coeur/types";
import type { Aller, Page } from "./App";
import { useNotifier } from "./Notifications";
import { messageDe, useDonnee } from "./outils";

export const natures: Record<NatureChamp, string> = {
  texte: "Texte court",
  texte_long: "Texte long",
  case: "Case à cocher",
  liste: "Liste de choix",
  nombre: "Nombre",
  date: "Date",
};

/** Le champ tel que la fiche le montrera, sans rien à saisir. */
function Apercu({ nature, libelle, choix }: { nature: NatureChamp; libelle: string; choix: string[] }) {
  if (nature === "case") {
    return (
      <label className="case apercu">
        <input type="checkbox" disabled /> {libelle}
      </label>
    );
  }
  return (
    <label className="apercu">
      {libelle}
      {nature === "texte_long" ? (
        <textarea rows={2} disabled />
      ) : nature === "liste" ? (
        <select disabled>
          <option>{choix[0] ?? "—"}</option>
        </select>
      ) : (
        <input disabled type={nature === "nombre" ? "number" : nature === "date" ? "date" : "text"} />
      )}
    </label>
  );
}

/** Le formulaire d'un nouveau champ, ouvert à l'endroit où il apparaîtra. */
function NouveauChamp({
  creer,
  annuler,
}: {
  creer: (libelle: string, nature: NatureChamp, choix?: string[]) => Promise<boolean>;
  annuler: () => void;
}) {
  const [libelle, setLibelle] = useState("");
  const [nature, setNature] = useState<NatureChamp>("texte");
  const [choix, setChoix] = useState("");
  return (
    <form
      className="nouveau-champ"
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        if (await creer(libelle, nature, nature === "liste" ? choix.split("\n") : undefined)) annuler();
      }}
    >
      <label>
        Libellé *
        <input required autoFocus value={libelle} onChange={(e) => setLibelle(e.target.value)} />
      </label>
      <label>
        Nature
        <select value={nature} onChange={(e) => setNature(e.target.value as NatureChamp)}>
          {Object.entries(natures).map(([valeur, nom]) => (
            <option key={valeur} value={valeur}>
              {nom}
            </option>
          ))}
        </select>
      </label>
      {nature === "liste" && (
        <label className="large">
          Choix proposés, un par ligne *
          <textarea rows={3} required value={choix} onChange={(e) => setChoix(e.target.value)} />
        </label>
      )}
      <div className="large">
        <p className="discrete">Aperçu</p>
        <Apercu nature={nature} libelle={libelle || "Libellé du champ"} choix={choix.split("\n").filter(Boolean)} />
      </div>
      <div className="actions large">
        <button className="principal" type="submit">
          Ajouter le champ
        </button>
        <button className="secondaire" type="button" onClick={annuler}>
          Annuler
        </button>
      </div>
    </form>
  );
}

/**
 * Le modèle de la fiche patient ou d'une séance : aucune donnée de patient n'y est lue.
 * Le titulaire y ajoute, renomme, déplace, masque et réaffiche ses champs ; chaque geste s'enregistre aussitôt.
 */
export function Personnaliser({
  cible,
  retour,
  aller,
}: {
  /** La fiche personnalisée : null pour la fiche patient, "appareils" pour la liste des appareils, sinon un type de séance. */
  cible: number | null | "appareils";
  retour: Page;
  aller: Aller;
}) {
  const notifier = useNotifier();
  const [choisie, setChoisie] = useState(cible);
  const [version, setVersion] = useState(0);
  const [erreur, setErreur] = useState("");
  /** Les gestes faits ici et pas encore annulés. */
  const [gestes, setGestes] = useState(0);
  const [renomme, setRenomme] = useState<number>();
  const [choixOuverts, setChoixOuverts] = useState<number>();
  /** La place où un nouveau champ s'ajoute, ou aucune. */
  const [ajoutA, setAjoutA] = useState<number>();
  const [glisse, setGlisse] = useState<number>();
  const [survole, setSurvole] = useState<number>();
  const { donnee, erreur: erreurLecture } = useDonnee(
    () =>
      Promise.all([
        window.coeur.listerChamps(),
        window.coeur.listerTypesSeance(),
        window.coeur.listerAppareils(),
        window.coeur.compterUtilisationsAppareils(),
      ]),
    [version],
  );
  if (erreurLecture) return <p role="alert">{erreurLecture}</p>;
  if (!donnee) return null;
  const [tous, types, appareils, utilisations] = donnee;
  const type: TypeSeance | undefined = types.find((t) => t.id === choisie);
  const champs = tous.filter((c) => c.typeId === choisie);

  async function geste(operation: () => Promise<unknown>): Promise<boolean> {
    setErreur("");
    try {
      await operation();
      setGestes((n) => n + 1);
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      setErreur(messageDe(e));
      return false;
    }
  }

  async function annuler() {
    setErreur("");
    try {
      const defait =
        choisie === "appareils"
          ? await window.coeur.annulerDernierChangementAppareil()
          : await window.coeur.annulerDernierChangementChamp();
      if (defait) notifier(`Annulé : ${defait}`);
      setGestes((n) => Math.max(0, n - 1));
      setVersion((v) => v + 1);
    } catch (e) {
      setErreur(messageDe(e));
    }
  }

  function choisir(valeur: string) {
    setChoisie(valeur === "" ? null : valeur === "appareils" ? "appareils" : Number(valeur));
    setAjoutA(undefined);
    setRenomme(undefined);
    setChoixOuverts(undefined);
  }

  const emplacement = (rang: number) =>
    ajoutA === rang ? (
      <NouveauChamp
        key={`ajout-${rang}`}
        annuler={() => setAjoutA(undefined)}
        creer={(libelle, nature, choix) =>
          geste(() => window.coeur.creerChamp({ typeId: choisie as number | null, libelle, nature, choix, rang }))
        }
      />
    ) : (
      <button key={`ici-${rang}`} className="ajout-ici" onClick={() => setAjoutA(rang)}>
        + Ajouter un champ ici
      </button>
    );

  function ligne(champ: Champ, rang: number) {
    const modifie = champ.id === renomme;
    return (
      <div key={champ.id}>
        {emplacement(rang)}
        <div
          className={`champ-modele${champ.masque ? " masque" : ""}${survole === champ.id ? " depot" : ""}`}
          draggable={!modifie}
          onDragStart={() => setGlisse(champ.id)}
          onDragEnd={() => {
            setGlisse(undefined);
            setSurvole(undefined);
          }}
          onDragOver={(e) => {
            if (glisse === undefined) return;
            e.preventDefault();
            setSurvole(champ.id);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (glisse !== undefined && glisse !== champ.id) geste(() => window.coeur.placerChamp(glisse, rang));
            setGlisse(undefined);
            setSurvole(undefined);
          }}
        >
          <span className="poignee" aria-hidden="true" title="Glisser pour déplacer">
            ⋮⋮
          </span>
          <div className="champ-corps">
            {modifie ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const nouveau = String(new FormData(e.currentTarget).get("libelle"));
                  if (nouveau.trim() === champ.libelle || (await geste(() => window.coeur.modifierChamp(champ.id, { libelle: nouveau })))) {
                    setRenomme(undefined);
                  }
                }}
              >
                <input
                  name="libelle"
                  aria-label="Libellé du champ"
                  required
                  autoFocus
                  defaultValue={champ.libelle}
                  onKeyDown={(e) => e.key === "Escape" && setRenomme(undefined)}
                  onFocus={(e) => e.currentTarget.select()}
                />{" "}
                <button className="principal" type="submit">
                  Valider
                </button>{" "}
                <button className="secondaire" type="button" onClick={() => setRenomme(undefined)}>
                  Annuler
                </button>
              </form>
            ) : (
              <>
                <button
                  className="libelle-champ"
                  title="Cliquer pour renommer"
                  onClick={() => {
                    setErreur("");
                    setRenomme(champ.id);
                  }}
                >
                  {champ.libelle}
                </button>{" "}
                <span className="discrete">{natures[champ.nature]}</span>
                {champ.masque && <span className="discrete"> · masqué</span>}
                <Apercu nature={champ.nature} libelle="" choix={champ.choix} />
              </>
            )}
            {champ.nature === "liste" && choixOuverts === champ.id && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const choix = String(new FormData(e.currentTarget).get("choix")).split("\n");
                  if (await geste(() => window.coeur.modifierChamp(champ.id, { libelle: champ.libelle, choix }))) {
                    setChoixOuverts(undefined);
                  }
                }}
              >
                <label>
                  Choix proposés, un par ligne
                  <textarea name="choix" rows={4} required autoFocus defaultValue={champ.choix.join("\n")} />
                </label>
                <div className="actions">
                  <button className="principal" type="submit">
                    Enregistrer les choix
                  </button>
                  <button className="secondaire" type="button" onClick={() => setChoixOuverts(undefined)}>
                    Annuler
                  </button>
                </div>
              </form>
            )}
          </div>
          <div className="actions-champ">
            <button
              className="lien"
              disabled={rang === 0}
              aria-label={`Monter ${champ.libelle}`}
              onClick={() => geste(() => window.coeur.deplacerChamp(champ.id, -1))}
            >
              ↑
            </button>
            <button
              className="lien"
              disabled={rang === champs.length - 1}
              aria-label={`Descendre ${champ.libelle}`}
              onClick={() => geste(() => window.coeur.deplacerChamp(champ.id, 1))}
            >
              ↓
            </button>
            {champ.nature === "liste" && (
              <button className="lien" onClick={() => setChoixOuverts(champ.id)}>
                Choix
              </button>
            )}
            <button
              className="lien"
              onClick={() =>
                geste(() => (champ.masque ? window.coeur.afficherChamp(champ.id) : window.coeur.masquerChamp(champ.id)))
              }
            >
              {champ.masque ? "Réafficher" : "Masquer"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="bandeau-fiche">
        <div>
          <h1>
            Personnaliser{" "}
            {choisie === null
              ? "la fiche patient"
              : choisie === "appareils"
                ? "les antécédents médicaux"
                : `la séance « ${type?.nom ?? ""} »`}
          </h1>
          <p>Modèle sans aucune donnée de patient. Chaque changement s'enregistre aussitôt.</p>
        </div>
        <div className="actions">
          <button className="secondaire" disabled={gestes === 0} onClick={annuler}>
            Annuler le dernier changement
          </button>
          <button className="principal" onClick={() => aller(retour)}>
            Terminer
          </button>
        </div>
      </div>
      <label className="compte">
        Personnaliser
        <select value={choisie ?? ""} onChange={(e) => choisir(e.target.value)}>
          <option value="">La fiche patient</option>
          <option value="appareils">Les antécédents médicaux</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              Une séance « {t.nom} »{t.actif ? "" : " (désactivé)"}
            </option>
          ))}
        </select>
      </label>
      {erreur && <p role="alert">{erreur}</p>}
      {choisie === "appareils" ? (
        <ListeAppareils appareils={appareils} utilisations={utilisations} geste={geste} />
      ) : (
        <>
      <section className="carte section">
        <h2>{choisie === null ? "Champs de base" : "Séance"}</h2>
        <p className="discrete">
          {choisie === null
            ? "Nom, prénom, naissance, coordonnées, profession et antécédents : toujours présents, ils ne se personnalisent pas."
            : "Date, motif, type, EVA et compte rendu : toujours présents. Les champs ci-dessous s'y ajoutent."}
        </p>
      </section>
      <section className="carte section">
        <h2>{choisie === null ? "Autres informations" : "Champs de ce type de séance"}</h2>
        <p className="discrete">
          Glissez un champ pour le déplacer, cliquez sur son libellé pour le renommer. Un champ ne se supprime pas : on le
          masque, et ce qui a été saisi est conservé.
        </p>
        {champs.length === 0 && <p>Aucun champ ajouté pour le moment.</p>}
        {champs.map(ligne)}
        {emplacement(champs.length)}
      </section>
      {type && (
        <ModeleCompteRendu
          key={`${type.id}-${type.modele}`}
          type={type}
          enregistrer={(modele) =>
            geste(() => window.coeur.modifierTypeSeance(type.id, { nom: type.nom, tarifCentimes: type.tarifCentimes, modele }))
          }
        />
      )}
        </>
      )}
    </>
  );
}

/** La liste des appareils des antécédents, façonnée comme les champs : ajout à une place, renommage, glisser-déposer, masquage. */
function ListeAppareils({
  appareils,
  utilisations,
  geste,
}: {
  appareils: Appareil[];
  utilisations: Record<number, number>;
  geste: (operation: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [renomme, setRenomme] = useState<number>();
  const [ajoutA, setAjoutA] = useState<number>();
  const [glisse, setGlisse] = useState<number>();
  const [survole, setSurvole] = useState<number>();

  const emplacement = (rang: number) =>
    ajoutA === rang ? (
      <form
        key={`ajout-${rang}`}
        className="nouveau-champ"
        onSubmit={async (e) => {
          e.preventDefault();
          const nom = String(new FormData(e.currentTarget).get("nom"));
          if (await geste(() => window.coeur.creerAppareil(nom, rang))) setAjoutA(undefined);
        }}
      >
        <label className="large">
          Nom de l'appareil *
          <input name="nom" required autoFocus />
        </label>
        <div className="actions large">
          <button className="principal" type="submit">
            Ajouter l'appareil
          </button>
          <button className="secondaire" type="button" onClick={() => setAjoutA(undefined)}>
            Annuler
          </button>
        </div>
      </form>
    ) : (
      <button key={`ici-${rang}`} className="ajout-ici" onClick={() => setAjoutA(rang)}>
        + Ajouter un appareil ici
      </button>
    );

  return (
    <section className="carte section">
      <h2>Appareils des antécédents médicaux</h2>
      <p className="discrete">
        Sur la fiche d'un patient, les antécédents proposent ces appareils : une case et un commentaire chacun. Glissez un
        appareil pour le déplacer, cliquez sur son nom pour le renommer. Un appareil ne se supprime pas : on le masque, et ce
        qui a été noté est conservé. Le nombre de fiches où il est coché aide à choisir ce que l'on masque.
      </p>
      {appareils.map((a, rang) => (
        <div key={a.id}>
          {emplacement(rang)}
          <div
            className={`champ-modele${a.masque ? " masque" : ""}${survole === a.id ? " depot" : ""}`}
            draggable={renomme !== a.id}
            onDragStart={() => setGlisse(a.id)}
            onDragEnd={() => {
              setGlisse(undefined);
              setSurvole(undefined);
            }}
            onDragOver={(e) => {
              if (glisse === undefined) return;
              e.preventDefault();
              setSurvole(a.id);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (glisse !== undefined && glisse !== a.id) geste(() => window.coeur.placerAppareil(glisse, rang));
              setGlisse(undefined);
              setSurvole(undefined);
            }}
          >
            <span className="poignee" aria-hidden="true">
              ⋮⋮
            </span>
            <div className="champ-corps">
              {renomme === a.id ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const nom = String(new FormData(e.currentTarget).get("nom"));
                    if (nom.trim() === a.nom || (await geste(() => window.coeur.renommerAppareil(a.id, nom)))) {
                      setRenomme(undefined);
                    }
                  }}
                >
                  <input
                    name="nom"
                    aria-label="Nom de l'appareil"
                    required
                    autoFocus
                    defaultValue={a.nom}
                    onKeyDown={(e) => e.key === "Escape" && setRenomme(undefined)}
                    onFocus={(e) => e.currentTarget.select()}
                  />{" "}
                  <button className="principal" type="submit">
                    Valider
                  </button>{" "}
                  <button className="secondaire" type="button" onClick={() => setRenomme(undefined)}>
                    Annuler
                  </button>
                </form>
              ) : (
                <>
                  <button className="libelle-champ" title="Cliquer pour renommer" onClick={() => setRenomme(a.id)}>
                    {a.nom}
                  </button>{" "}
                  <span className="discrete">
                    coché sur {utilisations[a.id] ?? 0} fiche{(utilisations[a.id] ?? 0) > 1 ? "s" : ""}
                    {a.masque && " · masqué"}
                  </span>
                </>
              )}
            </div>
            <div className="actions-champ">
              <button
                className="lien"
                disabled={rang === 0}
                aria-label={`Monter ${a.nom}`}
                onClick={() => geste(() => window.coeur.deplacerAppareil(a.id, -1))}
              >
                ↑
              </button>
              <button
                className="lien"
                disabled={rang === appareils.length - 1}
                aria-label={`Descendre ${a.nom}`}
                onClick={() => geste(() => window.coeur.deplacerAppareil(a.id, 1))}
              >
                ↓
              </button>
              <button
                className="lien"
                onClick={() => geste(() => (a.masque ? window.coeur.afficherAppareil(a.id) : window.coeur.masquerAppareil(a.id)))}
              >
                {a.masque ? "Réafficher" : "Masquer"}
              </button>
            </div>
          </div>
        </div>
      ))}
      {emplacement(appareils.length)}
    </section>
  );
}

function ModeleCompteRendu({ type, enregistrer }: { type: TypeSeance; enregistrer: (modele: string) => Promise<boolean> }) {
  return (
    <form
      className="carte section"
      onSubmit={async (e) => {
        e.preventDefault();
        await enregistrer(String(new FormData(e.currentTarget).get("modele")));
      }}
    >
      <h2>Modèle de compte rendu</h2>
      <label>
        Le compte rendu d'une nouvelle séance « {type.nom} » part de ce texte
        <textarea name="modele" rows={8} defaultValue={type.modele} />
      </label>
      <p className="discrete">
        Repères remplacés automatiquement : {"{patient}"} (prénom et nom), {"{age}"}, {"{date}"} (de la séance),{" "}
        {"{antecedents}"}, {"{traitements}"} et {"{champ:Libellé}"} (un champ de ce type de séance). Une information
        absente donne […], à compléter.
      </p>
      <button className="principal" type="submit">
        Enregistrer le modèle
      </button>
    </form>
  );
}
