# Appli Patients

Gestion locale des dossiers patients et de la facturation d'un cabinet d'ostéopathie.

> Ne jamais versionner de données de patients ni de secrets.

La [notice d'installation et de protection des données](docs/notice.md) est destinée à l'ostéopathe.

## Installer

Télécharger `Appli-Patients-Installation-x.y.z.exe` depuis la page [Releases](../../releases) et le lancer. L'application n'étant pas signée, Windows peut afficher « Windows a protégé votre ordinateur » : choisir « Informations complémentaires » puis « Exécuter quand même ».

Pour mettre à jour, lancer l'installateur de la nouvelle version : les données sont conservées.

## Lancer en développement

Node 24 est nécessaire.

```sh
npm ci
npm start
```
