import { useState, type ReactNode } from "react";
import type { Aller } from "./App";
import { Documents } from "./Documents";
import { antecedents, formaterAge, formaterJour, messageDe, sexes, useDonnee } from "./outils";
import { champsVisibles, formaterValeur } from "./Personnalises";
import { RetraitPatient } from "./RetraitPatient";
import { Seances, type Saisie } from "./Seances";
import { useSession } from "./Session";

function Section({ titre, ouverte, children }: { titre: string; ouverte?: boolean; children: ReactNode }) {
  return (
    <details className="carte section" open={ouverte}>
      <summary>
        <h2>{titre}</h2>
      </summary>
      {children}
    </details>
  );
}

function Informations({ lignes }: { lignes: Array<[string, string]> }) {
  return (
    <dl>
      {lignes.map(([libelle, valeur], rang) => (
        <div key={rang}>
          <dt>{libelle}</dt>
          <dd className="texte-libre">{valeur || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FichePatient({ id, aller }: { id: number; aller: Aller }) {
  // Change après un archivage ou une réactivation, pour relire la fiche.
  const [version, setVersion] = useState(0);
  const [saisie, setSaisie] = useState<Saisie>();
  const [echecAlerte, setEchecAlerte] = useState("");
  const { estAdmin } = useSession();
  const { donnee, erreur } = useDonnee(
    () => Promise.all([window.coeur.lirePatient(id), window.coeur.listerChamps(), window.coeur.alertesPatient(id)]),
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
  const [patient, champs, alertes] = donnee;
  const ajoutes = champsVisibles(champs, null);

  const responsable = [patient.responsablePrenom, patient.responsableNom].filter(Boolean).join(" ");
  const reperes = [
    patient.nomNaissance && `Nom de naissance : ${patient.nomNaissance}`,
    patient.ageEnMois !== null && formaterAge(patient.ageEnMois),
  ].filter(Boolean);

  return (
    <>
      <button className="lien" onClick={() => aller({ nom: "patients" })}>
        ← Tous les patients
      </button>
      <div className="entete-fiche">
        <div>
          <h1>
            {patient.prenom} {patient.nom}
          </h1>
          {reperes.length > 0 && <p>{reperes.join(" · ")}</p>}
        </div>
        <div className="actions">
          {/* Une seule saisie à la fois, pour ne pas perdre un compte rendu en cours. */}
          <button className="principal" disabled={saisie !== undefined} onClick={() => setSaisie("nouvelle")}>
            Nouvelle séance
          </button>
          <button className="secondaire" onClick={() => aller({ nom: "modifierPatient", id })}>
            Modifier la fiche
          </button>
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
      <Section titre="État civil" ouverte>
        <Informations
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
        <Section titre="Autres informations" ouverte={ajoutes.some((c) => patient.personnalises[c.id])}>
          <Informations lignes={ajoutes.map((c) => [c.libelle, formaterValeur(c, patient.personnalises[c.id])])} />
        </Section>
      )}
      <Section titre="Antécédents" ouverte={antecedents.some(([nom]) => patient[nom])}>
        <Informations lignes={antecedents.map(([nom, libelle]) => [libelle, patient[nom]])} />
      </Section>
      <Section titre="Liens et proches">
        {responsable || patient.responsableTelephone ? (
          <Informations
            lignes={[
              ["Responsable légal", responsable],
              ["Téléphone", patient.responsableTelephone],
            ]}
          />
        ) : (
          <p>Aucun proche enregistré.</p>
        )}
      </Section>
      <Section titre="Documents">
        <Documents patientId={id} />
      </Section>
      <Seances patientId={id} aller={aller} saisie={saisie} setSaisie={setSaisie} apres={() => setVersion((v) => v + 1)} />
      {estAdmin && <RetraitPatient patient={patient} aller={aller} apres={() => setVersion(version + 1)} />}
    </>
  );
}
