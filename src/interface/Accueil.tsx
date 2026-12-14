import type { ReactNode } from "react";
import type { Aller } from "./App";
import { Badge, EtatVide, Tuile, Tuiles } from "./Composants";
import { Frequentation } from "./Frequentation";
import { formaterJour, formaterMontant, useDonnee } from "./outils";
import { useSession } from "./Session";

function Carte({ titre, children, large }: { titre: string; children: ReactNode; large?: boolean }) {
  return (
    <section className={`carte section${large ? " pleine-largeur" : ""}`}>
      <h2>{titre}</h2>
      {children}
    </section>
  );
}

export function Accueil({ aller }: { aller: Aller }) {
  const { estAdmin } = useSession();
  const { donnee: t, erreur } = useDonnee(() => window.coeur.tableauDeBord(), []);

  return (
    <>
      <h1>Bienvenue</h1>
      {erreur && <p role="alert">{erreur}</p>}
      {t && (
        <>
          <Tuiles>
            <Tuile
              libelle="Séances ce mois-ci"
              valeur={t.seancesDuMois}
              precision={`${t.seancesMoisPrecedent} le mois dernier`}
            />
            {t.encaisseDuMoisCentimes !== null && (
              <Tuile libelle="Encaissé ce mois-ci" valeur={formaterMontant(t.encaisseDuMoisCentimes)} />
            )}
            {t.facturesEnAttente !== null && <Tuile libelle="Factures en attente" valeur={t.facturesEnAttente} />}
            <Tuile libelle="Alertes actives" valeur={t.nombreAlertes} />
          </Tuiles>
          <div className="actions rangee-accueil">
            <button className="principal" onClick={() => aller({ nom: "nouveauPatient" })}>
              Nouveau patient
            </button>
            <button className="secondaire" onClick={() => aller({ nom: "patients" })}>
              Voir les patients
            </button>
          </div>
          <div className="grille-accueil">
            <Carte titre="Derniers patients vus">
              {t.derniersPatients.length === 0 ? (
                <EtatVide>Aucune séance pour le moment.</EtatVide>
              ) : (
                <ul className="liste-accueil">
                  {t.derniersPatients.map((p) => (
                    <li key={p.id}>
                      <button className="lien" onClick={() => aller({ nom: "patient", id: p.id })}>
                        {p.prenom} {p.nom}
                      </button>
                      <span className="discrete">{formaterJour(p.derniereSeance)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Carte>
            <Carte titre="Alertes à ne pas oublier">
              {t.alertes.length === 0 ? (
                <EtatVide>Aucune alerte active.</EtatVide>
              ) : (
                <ul className="liste-accueil">
                  {t.alertes.map((a, rang) => (
                    <li key={rang}>
                      <button className="lien" onClick={() => aller({ nom: "patient", id: a.patientId })}>
                        {a.patient}
                      </button>
                      <span>
                        <Badge etat="annulee">{a.appareil}</Badge> {a.note && <span className="discrete">{a.note}</span>}
                      </span>
                    </li>
                  ))}
                  {t.nombreAlertes > t.alertes.length && (
                    <li className="discrete">… et {t.nombreAlertes - t.alertes.length} autre(s).</li>
                  )}
                </ul>
              )}
            </Carte>
            {estAdmin && t.impayes && (
              <Carte large titre="À relancer : plus anciennes factures en attente">
                {t.impayes.length === 0 ? (
                  <EtatVide>Aucune facture en attente.</EtatVide>
                ) : (
                  <ul className="liste-accueil">
                    {t.impayes.map((f) => (
                      <li key={f.id}>
                        <button className="lien" onClick={() => aller({ nom: "facture", id: f.id })}>
                          {f.numero} · {f.patient}
                        </button>
                        <span className="discrete">
                          {formaterJour(f.dateEmission)} · {formaterMontant(f.montantCentimes)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Carte>
            )}
          </div>
        </>
      )}
      <Frequentation />
    </>
  );
}
