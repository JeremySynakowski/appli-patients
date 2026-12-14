# OstéoSuivi

Application Windows, entièrement locale, de gestion des patients d'un cabinet d'ostéopathie.
Spec : issue GitHub #1. Tickets : sous-issues de #1.

## Règles non négociables

- Jamais de données réelles de patients dans le dépôt, les tests, les issues ou les PR : uniquement des données fictives.
- Aucun appel réseau depuis l'application ; polices et images sont embarquées.
- L'interface n'accède aux données que par le cœur métier (`window.coeur`). Jamais de base ni de fichiers côté interface.
- Aucune information médicale sur les factures.
- Toute opération qui lit ou écrit des dossiers passe par `proteger` dans `src/coeur/index.ts` : rien sans le code. Ce qu'un remplaçant n'a pas le droit de faire passe par `acces.exigerAdmin`.
- Une migration publiée ne se modifie pas : on en ajoute une.

## Commandes

| Commande | Effet |
|---|---|
| `npm ci` | installe les dépendances |
| `npm test` | tous les tests (`tests/**/*.test.ts`) |
| `npx vitest run tests/coeur.test.ts` | un seul fichier |
| `npm run typecheck` | vérification des types |
| `npm start` | construit et lance l'application (données dans `donnees-dev`) |
| `npm run installer` | construit l'installateur Windows (sous Windows) |

## Index

- `src/coeur/` : cœur métier (règles, base SQLite via `node:sqlite`). Ne dépend ni d'Electron ni de React.
- `src/coeur/migrations.ts` : schéma de la base.
- `src/coeur/restauration.ts` : vérifie tout avant de remplacer la base, puis ferme le cœur, que `main.ts` rouvre.
- `src/coeur/factures.ts` : numérotation, émission et annulations. Une facture émise ne se modifie ni ne se supprime (seule une annulation, sans avoir, la marque « annulée » : le numéro reste en base et ne sert plus) : ne jamais ajouter d'opération qui le permette. Il n'y a pas de facture « en attente » : elle est toujours réglée à l'émission.
- `src/coeur/reglements.ts` : règles d'un règlement (mode, date), écrit avec la facture.
- `src/coeur/compta.ts` : totaux d'une période et export Excel (écrit par `xlsx.ts`, sans bibliothèque).
- `src/coeur/typesSeance.ts` : types de consultation et leur tarif proposé. Un type est une information médicale : jamais sur une facture.
- `src/coeur/champs.ts` : champs ajoutés par le titulaire à la fiche patient et aux séances. Un champ se masque, ne se supprime jamais. Leurs valeurs sont médicales : jamais sur une facture.
- `docs/notice.md` : notice pour l'ostéopathe ; elle cite les libellés des écrans, à tenir à jour avec eux.
- `src/coeur/acces.ts` : connexion par code à 4 chiffres. `src/coeur/comptes.ts` : titulaire (compte n° 1) et remplaçants. `src/coeur/sauvegarde.ts` : format chiffré des sauvegardes (un changement de format doit rester capable de relire les anciennes).
- `src/main/` : fenêtre Electron ; `pont.ts` liste ce que l'interface peut demander ; `impression.ts` : PDF et impression (mise en page dans le `@media print` de `style.css`).
- `src/interface/` : écrans React ; couleurs et typographie dans `style.css`.
- `assets/` : logo de l'application (`logo-osteosuivi.webp`), logo du cabinet pour les documents imprimés (`logo.webp`) et icône.
- `scripts/version.ts` : numéro de version, calculé par `.github/workflows/version.yml` d'après les titres de PR. Ne jamais l'écrire à la main.
- `scripts/verifier-installation.ps1` : installation réelle, vérifiée par la CI.

## Conventions

- Vocabulaire du domaine en français dans le code (patient, séance, facture, règlement).
- Tests uniquement par l'interface du cœur métier, avec une vraie base dans un dossier temporaire et une horloge fournie.
- Titre de PR en français ; « Correctif », « Correction » ou « Fix » en tête pour un correctif.
- Fusion en squash uniquement, avec le titre de la PR comme titre du commit : le numéro de version en dépend.
