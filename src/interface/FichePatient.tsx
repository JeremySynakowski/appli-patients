import { useState } from "react";
import type { Aller } from "./App";
import { formaterJour, useDonnee } from "./outils";
import { RetraitPatient } from "./RetraitPatient";
import { Seances } from "./Seances";
import { useSession } from "./Session";

function Informations({ titre, lignes }: { titre: string; lignes: Array<[string, string]> }) {
  return (
    <section className="carte">
      <h2>{titre}</h2>
      <dl>
        {lignes.map(([libelle, valeur]) => (
          <div key={libelle}>
            <dt>{libelle}</dt>
            <dd>{valeur || "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function FichePatient({ id, aller }: { id: number; aller: Aller }) {
  // Change après un archivage ou une réactivation, pour relire la fiche.
  const [version, setVersion] = useState(0);
  const { estAdmin } = useSession();
  const { donnee: patient, erreur } = useDonnee(() => window.coeur.lirePatient(id), [id, version]);

  if (erreur) return <p role="alert">{erreur}</p>;
  if (!patient) return null;

  const responsable = [patient.responsablePrenom, patient.responsableNom].filter(Boolean).join(" ");

  return (
    <>
      <button className="lien" onClick={() => aller({ nom: "patients" })}>
        ← Tous les patients
      </button>
      <div className="titre">
        <h1>
          {patient.prenom} {patient.nom}
        </h1>
        <button className="principal" onClick={() => aller({ nom: "modifierPatient", id })}>
          Modifier la fiche
        </button>
      </div>
      {patient.archive && (
        <p className="avertissement" role="status">
          Patient archivé : il n'apparaît plus dans la liste courante.
        </p>
      )}
      <Informations
        titre="Identité et coordonnées"
        lignes={[
          ["Date de naissance", formaterJour(patient.dateNaissance)],
          ["Adresse", [patient.adresse, `${patient.codePostal} ${patient.ville}`.trim()].filter(Boolean).join(", ")],
          ["Téléphone", patient.telephone],
          ["E-mail", patient.email],
          ["Profession", patient.profession],
        ]}
      />
      {(responsable || patient.responsableTelephone) && (
        <Informations
          titre="Responsable légal"
          lignes={[
            ["Nom", responsable],
            ["Téléphone", patient.responsableTelephone],
          ]}
        />
      )}
      <section className="carte">
        <h2>Antécédents</h2>
        <p className="texte-libre">{patient.antecedents || "—"}</p>
      </section>
      <Seances patientId={id} aller={aller} />
      {estAdmin && <RetraitPatient patient={patient} aller={aller} apres={() => setVersion(version + 1)} />}
    </>
  );
}
