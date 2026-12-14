import { useState, type ReactNode } from "react";
import type { Aller } from "./App";
import { Badge, Onglets } from "./Composants";
import { Documents } from "./Documents";
import { Liens } from "./Liens";
import { antecedents, formaterAge, formaterJour, formaterMontant, messageDe, sexes, useDonnee } from "./outils";
import { champsVisibles, formaterValeur } from "./Personnalises";
import { RetraitPatient } from "./RetraitPatient";
import { SyntheseBilan } from "./SyntheseBilan";
import { Seances, type Saisie } from "./Seances";
import { useSession } from "./Session";

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="carte section">
      <h2>{titre}</h2>
      {children}
    </section>
  );
}

/** Les informations renseignées ; les lignes vides n'occupent pas de place sauf si on les demande. */
function Informations({ lignes, vides }: { lignes: Array<[string, string]>; vides: boolean }) {
  const affichees = vides ? lignes : lignes.filter(([, valeur]) => valeur);
  if (affichees.length === 0) return <p className="discrete">Rien de renseigné.</p>;
  return (
    <dl>
      {affichees.map(([libelle, valeur], rang) => (
        <div key={rang}>
          <dt>{libelle}</dt>
          <dd className="texte-libre">{valeur || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

type OngletFiche = "resume" | "seances" | "facturation" | "documents";

export function FichePatient({ id, aller }: { id: number; aller: Aller }) {
  // Change après un archivage ou une réactivation, pour relire la fiche.
  const [version, setVersion] = useState(0);
  const [saisie, setSaisie] = useState<Saisie>();
  const [echecAlerte, setEchecAlerte] = useState("");
  const [onglet, setOnglet] = useState<OngletFiche>("resume");
  const [vides, setVides] = useState(false);
  const { estAdmin } = useSession();
  const { donnee, erreur } = useDonnee(
    () =>
      Promise.all([
        window.coeur.lirePatient(id),
        window.coeur.listerChamps(),
        window.coeur.alertesPatient(id),
        window.coeur.synthesePatient(id),
        // Les factures sont réservées au titulaire.
        estAdmin ? window.coeur.listerFactures() : Promise.resolve([]),
      ]),
    [id, version],
  );

  async function lever(seanceId: number, appareilId: number) {
    setEchecAlerte("");
    try {
      await window.coeur.leverAlerte(seanceId, appareilId);
      setVersion((v) => v + 1);
    } catch (e) {
      setEchecAlerte(messageDe(e));
    }
  }

  if (erreur) return <p role="alert">{erreur}</p>;
  if (!donnee) return null;
  const [patient, champs, alertes, synthese, toutesFactures] = donnee;
  const factures = toutesFactures.filter((f) => f.patientId === id);
  const ajoutes = champsVisibles(champs, null);

  const responsable = [patient.responsablePrenom, patient.responsableNom].filter(Boolean).join(" ");
  const reperes = [
    patient.nomNaissance && `Nom de naissance : ${patient.nomNaissance}`,
    patient.ageEnMois !== null && formaterAge(patient.ageEnMois),
  ].filter(Boolean);

  const onglets: Array<{ id: OngletFiche; libelle: string }> = [
    { id: "resume", libelle: "Résumé" },
    { id: "seances", libelle: "Séances" },
    ...(estAdmin ? [{ id: "facturation" as const, libelle: "Facturation" }] : []),
    { id: "documents", libelle: "Documents et liens" },
  ];

  return (
    <>
      <button className="lien" onClick={() => aller({ nom: "patients" })}>
        ← Tous les patients
      </button>
      {/* Le bandeau reste affiché quand la fiche défile : on sait toujours de qui l'on parle. */}
      <div className="bandeau-fiche">
        <div>
          <h1>
            {patient.prenom} {patient.nom}
          </h1>
          <p>
            {reperes.join(" · ")}
            {alertes.length > 0 && (
              <>
                {reperes.length > 0 && " · "}
                <Badge etat="annulee">
                  {alertes.length} alerte{alertes.length > 1 ? "s" : ""}
                </Badge>
              </>
            )}
          </p>
        </div>
        <div className="actions">
          <button
            className="principal"
            onClick={() => {
              setOnglet("seances");
              setSaisie("nouvelle");
            }}
          >
            Nouvelle séance
          </button>
          <button className="secondaire" onClick={() => aller({ nom: "modifierPatient", id })}>
            Modifier la fiche
          </button>
          {estAdmin && (
            <button
              className="secondaire"
              onClick={() => aller({ nom: "personnaliser", cible: null, retour: { nom: "patient", id } })}
            >
              Personnaliser
            </button>
          )}
        </div>
      </div>
      {alertes.length > 0 && (
        <section className="alertes" aria-label="Alertes du patient">
          <h2>Alertes</h2>
          {echecAlerte && <p role="alert">{echecAlerte}</p>}
          <ul>
            {alertes.map((a) => (
              <li key={`${a.seanceId}-${a.appareilId}`}>
                <strong>{a.appareil}</strong>
                {a.note && ` : ${a.note}`} <small>(séance du {formaterJour(a.date)})</small>{" "}
                <button className="lien" onClick={() => lever(a.seanceId, a.appareilId)}>
                  Lever l'alerte
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {patient.archive && (
        <p className="avertissement" role="status">
          Patient archivé : il n'apparaît plus dans la liste courante.
        </p>
      )}
      <Onglets onglets={onglets} actif={onglet} choisir={setOnglet} />
      {onglet === "resume" && (
        <div id="panneau-resume" role="tabpanel" aria-labelledby="onglet-resume">
          <Section titre="État civil">
            <Informations
              vides={vides}
              lignes={[
                ["Date de naissance", formaterJour(patient.dateNaissance)],
                ["Sexe", sexes[patient.sexe]],
                ["Ville", patient.ville],
                ["Téléphone", patient.telephone],
                ["E-mail", patient.email],
                ["Profession", patient.profession],
              ]}
            />
          </Section>
          {ajoutes.length > 0 && (
            <Section titre="Autres informations">
              <Informations
                vides={vides}
                lignes={ajoutes.map((c) => [
                  c.libelle,
                  patient.personnalises[c.id] ? formaterValeur(c, patient.personnalises[c.id]) : "",
                ])}
              />
            </Section>
          )}
          <Section titre="Antécédents">
            <Informations vides={vides} lignes={antecedents.map(([nom, libelle]) => [libelle, patient[nom]])} />
          </Section>
          <Section titre="Bilan par appareil">
            <SyntheseBilan synthese={synthese} patientId={id} />
          </Section>
          <button className="lien" onClick={() => setVides(!vides)}>
            {vides ? "Masquer les champs vides" : "Voir les champs vides"}
          </button>
        </div>
      )}
      {onglet === "seances" && (
        <Seances patientId={id} aller={aller} saisie={saisie} setSaisie={setSaisie} apres={() => setVersion((v) => v + 1)} />
      )}
      {onglet === "facturation" && (
        <div id="panneau-facturation" role="tabpanel" aria-labelledby="onglet-facturation">
          {factures.length === 0 ? (
            <p className="etat-vide">Aucune facture pour ce patient. Facturez une séance depuis l'onglet « Séances ».</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th scope="col">Numéro</th>
                  <th scope="col">Date</th>
                  <th scope="col">État</th>
                  <th scope="col" className="nombre">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {factures.map((f) => (
                  <tr key={f.id} onClick={() => aller({ nom: "facture", id: f.id })}>
                    <td>
                      <button className="lien">{f.numero}</button>
                    </td>
                    <td>{formaterJour(f.dateEmission)}</td>
                    <td>
                      {f.annule ? (
                        <Badge etat="annulee">Avoir de {f.annule.numero}</Badge>
                      ) : f.annuleePar ? (
                        <Badge etat="annulee">Annulée</Badge>
                      ) : f.reglement ? (
                        <Badge etat="reglee">Réglée</Badge>
                      ) : (
                        <Badge etat="attente">En attente</Badge>
                      )}
                    </td>
                    <td className="nombre">{formaterMontant(f.montantCentimes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      {onglet === "documents" && (
        <div id="panneau-documents" role="tabpanel" aria-labelledby="onglet-documents">
          <Section titre="Liens et proches">
            <Liens
              patientId={id}
              aller={aller}
              ancienResponsable={[responsable, patient.responsableTelephone].filter(Boolean).join(" · ")}
            />
          </Section>
          <Section titre="Documents">
            <Documents patientId={id} />
          </Section>
        </div>
      )}
      {estAdmin && <RetraitPatient patient={patient} aller={aller} apres={() => setVersion(version + 1)} />}
    </>
  );
}
