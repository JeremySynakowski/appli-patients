# OstéoSuivi — notice d'installation et de protection des données

Vos dossiers restent sur votre PC. L'application n'envoie rien sur internet : leur protection, et leur sauvegarde, reposent sur vous. Cette notice dit comment faire.

**À faire le premier jour**

1. Installer l'application.
2. Activer le chiffrement du disque Windows.
3. Choisir votre code et noter le code de secours.
4. Configurer la sauvegarde sur une clé USB ou un disque externe.

## 1. Installer

1. Récupérez le fichier `OsteoSuivi-Installation-x.y.z.exe` (page [Releases](../../../releases) du projet, ou transmis par la personne qui s'occupe de l'application).
2. Double-cliquez dessus.
3. Si Windows affiche « Windows a protégé votre ordinateur » : cliquez sur « Informations complémentaires », puis « Exécuter quand même ». Ce message apparaît parce que l'application n'est pas signée. Ne le faites que pour un fichier dont vous connaissez la provenance.

Un raccourci « OstéoSuivi » est ajouté sur le Bureau.

## 2. Mettre à jour

1. Faites une sauvegarde (Configuration → « Sauvegarder maintenant »).
2. Fermez l'application.
3. Lancez l'installateur de la nouvelle version.

Vos données sont conservées. Il n'y a rien à désinstaller avant.

## 3. Chiffrer le disque du PC

Le code à 4 chiffres empêche d'ouvrir l'application, mais **ne chiffre pas les fichiers du PC**. En cas de vol, c'est le chiffrement de Windows qui protège vos dossiers. Activez l'une de ces deux options.

**Chiffrement de l'appareil** (la plupart des PC récents, y compris Windows Famille)

- Windows 11 : Paramètres → Confidentialité et sécurité → Chiffrement de l'appareil → Activé.
- Windows 10 : Paramètres → Mise à jour et sécurité → Chiffrement de l'appareil → Activer.

**BitLocker** (Windows Professionnel)

1. Dans le menu Démarrer, cherchez « Gérer BitLocker ».
2. En face du disque C:, cliquez sur « Activer BitLocker » et suivez les étapes.

Dans les deux cas, **conservez la clé de récupération** que Windows propose d'enregistrer, ailleurs que sur ce PC. Sans elle, une panne peut rendre le disque illisible.

Si aucune des deux options n'apparaît, votre PC ou votre version de Windows ne la permet pas : demandez conseil avant d'y saisir de vrais dossiers.

Protégez aussi votre session Windows par un mot de passe, et verrouillez-la (touches Windows + L) quand vous vous éloignez. L'application ne se verrouille qu'à sa fermeture.

## 4. Code d'accès et code de secours

Au premier lancement, vous choisissez un **code à 4 chiffres**, demandé à chaque ouverture. L'application affiche ensuite un **code de secours**, une seule fois.

- Recopiez le code de secours sur papier et rangez-le loin du PC.
- **Code oublié ?** Sur l'écran d'ouverture, cliquez sur « Code oublié ? », saisissez le code de secours et choisissez un nouveau code. Un **nouveau** code de secours vous est donné : notez-le, l'ancien ne marche plus.
- Pour changer de code : Configuration → « Code d'accès ».

Si vous perdez à la fois le code et le code de secours, l'application ne peut plus être ouverte.

### Remplaçants

Configuration → « Remplaçants » → « Ajouter un remplaçant ». Chacun a son propre code, et l'écran d'ouverture demande alors qui se connecte. Avant de laisser le PC à un remplaçant, cliquez sur « Se déconnecter ».

Un remplaçant voit et modifie les fiches, saisit ses séances et lit celles des autres. Il peut facturer ses propres séances (« Facturer » ou « Facturer et encaisser »), en indiquant comment la séance a été réglée (espèces, chèque, carte, virement), puis imprimer la facture ou l'enregistrer en PDF : elle est à votre nom, sur la même numérotation, et mentionne le sien. Ce qu'il encaisse compte dans sa rétrocession. L'annulation d'une facture reste la vôtre. Il n'a accès ni à la liste des factures, ni à la comptabilité, ni à la configuration, ni à l'archivage ou la suppression d'un patient. S'il oublie son code, donnez-lui-en un nouveau ; à la fin du remplacement, désactivez son compte.

## 5. Sauvegarder

Sans sauvegarde, une panne du PC fait tout perdre.

1. Branchez une clé USB ou un disque externe.
2. Configuration → « Sauvegarde » → « Choisir… » et désignez un dossier sur ce support.
3. Choisissez un mot de passe d'au moins 8 caractères.
4. Cliquez sur « Activer la sauvegarde ».

**Notez ce mot de passe sur papier.** Sans lui, une sauvegarde ne peut pas être relue, et personne ne peut le retrouver.

Ensuite :

- une sauvegarde est faite à chaque fermeture de l'application, si le support est branché ;
- « Sauvegarder maintenant » en fait une à tout moment ;
- les 30 dernières sont conservées ;
- un bandeau vous prévient si une sauvegarde échoue, ou si aucune n'a réussi depuis plus de 7 jours.

Les sauvegardes sont chiffrées. Rangez le support à l'écart du PC : un vol ou un incendie ne doit pas emporter les deux.

## 6. Restaurer

Pour retrouver vos dossiers sur un nouveau PC, ou après un problème.

1. Branchez le support de sauvegarde.
2. Sur un PC où l'application vient d'être installée : cliquez sur « J'ai une sauvegarde à restaurer ». Sinon : Configuration → « Restaurer une sauvegarde… ».
3. Choisissez le fichier `.sauvegarde` le plus récent (la date est dans son nom) et saisissez le mot de passe de sauvegarde.
4. Cliquez sur « Restaurer cette sauvegarde ».
5. Ouvrez avec le code **que vous utilisiez au moment de cette sauvegarde** (son code de secours est celui de la même époque).
6. L'application vous demande le numéro de la prochaine facture. Si vous avez remis des factures après la date de la sauvegarde, indiquez le numéro qui suit la dernière remise : un numéro ne doit jamais servir deux fois.

Les données qui étaient sur le PC avant la restauration sont remplacées ; une copie en est gardée.

Essayez une restauration une fois, au calme : c'est la seule façon de savoir que vos sauvegardes fonctionnent.

## 6 bis. La fiche et la liste des patients

La liste « Patients » montre pour chacun son âge et sa « Dernière séance » (« Jamais vu » sinon). Cliquez l'en-tête « Nom », « Âge » ou « Dernière séance » pour trier (par défaut : par nom ; par âge, le plus jeune d'abord ; par dernière séance, la plus récente d'abord).

La fiche d'un patient garde son nom, son âge et les boutons « Nouvelle séance », « Modifier la fiche » et, pour le titulaire, « Personnaliser » en haut, même quand vous faites défiler. En dessous, quatre onglets : « Résumé » (état civil, autres informations, antécédents), « Séances », « Facturation » (les factures du patient, réservée au titulaire) et « Documents et liens ». Dans « Résumé », les informations non renseignées ne sont pas affichées ; « Voir les champs vides » les montre.

## 7. Archiver ou supprimer un patient

- **Archiver** retire le patient de la liste courante. Son dossier reste consultable (« Voir les patients archivés ») et peut être réactivé.
- **Supprimer définitivement** efface sa fiche, ses antécédents et ses séances. Les factures déjà émises sont conservées.

Avant de supprimer, vérifiez la durée pendant laquelle vous devez conserver ses dossiers.

Après une suppression, le dossier existe encore :

- dans les sauvegardes faites auparavant, jusqu'à ce que 30 sauvegardes plus récentes les aient remplacées (ou que vous les effaciez) ;
- dans les copies de sécurité que l'application fait sur le PC avant une mise à jour ou une restauration. Pour les effacer : tapez `%APPDATA%\Appli Patients\donnees\copies` dans la barre d'adresse de l'Explorateur et supprimez les fichiers de ce dossier. Ne touchez à rien d'autre dans `donnees`.

## 8. Où sont les données

Dans `%APPDATA%\Appli Patients\donnees`, sur ce PC. Désinstaller l'application ne les efface pas.

Ne copiez pas ce dossier à la main pour sauvegarder, et n'envoyez ces fichiers à personne : utilisez la sauvegarde de l'application.

## 8 bis. La Configuration en onglets

Le menu « Configuration » est rangé en quatre onglets : « Cabinet » (vos informations professionnelles), « Consultation » (champs personnalisés, antécédents par appareil), « Comptes » (remplaçants et code d'accès) et « Sauvegarde » (sauvegarde et restauration). Les noms de sections cités dans cette notice (« Configuration → … ») se trouvent dans l'onglet correspondant.

## 9. Types de consultation

Chaque séance peut porter un type (Adulte, Enfant, Bébé…). Les types sont fixés : l'application ne propose pas de les renommer, de les ajouter ni de leur donner un tarif, toutes les séances étant au tarif habituel de la Configuration → « Cabinet », qui préremplit la facture (le montant reste modifiable). Le type n'apparaît jamais sur la facture.

Chaque type a aussi un « Modèle de compte rendu », qui se règle dans le modèle de séance (Configuration → « Consultation » → « Champs personnalisés » → « Personnaliser la séance … », ou « Personnaliser cette séance » dans une séance). C'est un texte dont part le compte rendu d'une nouvelle séance de ce type : à la création, dès que vous choisissez le type, il remplit « Compte rendu », et vous le modifiez librement. Les repères entre accolades sont remplacés automatiquement : `{patient}` (prénom et nom), `{age}`, `{date}` (de la séance), `{antecedents}`, `{traitements}` et `{champ:Libellé}` (un champ de ce type de consultation, tel qu'il est saisi dans la séance). Une information absente donne « […] », à compléter ; écrivez vous-même « […] » là où vous voulez une zone à remplir. Un repère inconnu est refusé à l'enregistrement. Changer de type ne remplace jamais un texte que vous avez saisi ; « Insérer le modèle » le reprend à la demande, à la date et aux champs actuels (il s'ajoute à la suite d'un texte déjà saisi).

## 10. Comptabilité

Le menu « Comptabilité » montre, pour la « Période » choisie (le mois en cours par défaut ; la liste propose des raccourcis, et les dates « Du » et « Au » permettent une période libre, comme dans « Statistiques ») : en tuiles, le nombre de « Séances » de la période, le total facturé, le total encaissé et l'encaissé par mode de règlement (selon la date de la facture, réglée le jour même) ; puis la carte « Séances et facturé », puis le détail par praticien (avec ses séances) et la liste « Factures de la période », qui montre les factures émises. Elle se filtre par « Praticien » et par « Numéro ou destinataire » (sans tenir compte des accents), et se parcourt par pages ; une facture n'y figure qu'une fois. Le menu « Factures » propose en plus le filtre « État » (toutes, réglées, annulées). Une facture n'a que deux statuts : « Réglée » (toutes le sont dès leur émission) et « Annulée ». Une facture annulée reste dans la liste « Factures », mais ne compte dans aucun total ni dans aucune liste de la comptabilité.

La carte « Séances et facturé » dit si le nombre de séances et le montant facturé racontent la même chose : elle multiplie les séances de la période par leur tarif proposé (celui du type de séance, sinon le tarif du cabinet) et compare au total facturé. À 5 % près, c'est « Cohérent » ; sinon « Moins facturé que prévu » (il manque du facturé) ou « Plus facturé que prévu ». Elle indique aussi combien de séances de la période n'ont pas de facture. Le facturé suit la date d'émission et les séances leur date : sur une période courte, un écart peut simplement venir d'une facture émise le mois suivant.

Plus bas, « Rétrocession des remplaçants » donne, pour le « Mois » choisi (le mois en cours par défaut) et pour chaque remplaçant, le nombre de séances, l'encaissé et la rétrocession, c'est-à-dire ce que vous lui devez. Le « Taux (%) » est réglable par remplaçant (70 % par défaut) : modifiez-le dans la case, il s'enregistre en la quittant. Le taux en vigueur s'applique à tous les mois affichés ; notez donc ce que vous avez déjà versé avant de le changer. L'encaissé suit la date de la facture, et une facture annulée n'y figure pas, même si elle avait été réglée.

« Exporter en Excel » enregistre la période dans un fichier `.xlsx` pour votre comptable (avec le nombre de séances et l'écart). Il contient les noms des patients, mais aucune information médicale ; il n'est pas chiffré : rangez-le et transmettez-le avec précaution.

### Remises en banque

Dans « Comptabilité », « Remises en banque » liste les « Chèques et espèces à remettre » : les règlements par chèque ou en espèces pas encore portés à la banque (les cartes et virements n'y figurent pas, ni les factures annulées). Cochez ceux que vous déposez (« Tout sélectionner » les prend tous), vérifiez la « Date de la remise », puis « Créer la remise » : ces règlements sont alors marqués remis et ne réapparaissent plus. Le « Bordereau » de la remise s'ouvre : « Imprimer » ou « Enregistrer en PDF » pour le joindre au dépôt. Il liste chaque chèque et chaque espèce (patient, facture, montant) avec les totaux, sans aucune information médicale. Les remises déjà faites se rouvrent dans « Remises faites ». Une remise ne se modifie pas.

## 11. Séances

Sur la fiche d'un patient, l'onglet « Séances » garde l'historique. « Nouvelle séance » (en haut de la fiche) ouvre un panneau à droite : la fiche reste visible dessous. « Modifier » sur une séance ouvre le même panneau. Seuls la date et le motif sont obligatoires. Vous pouvez aussi noter l'« Heure », la « Douleur avant (EVA) » et la « Douleur après (EVA) » en cliquant une valeur de 0 à 10 (« Effacer » la retire), et cocher « Séance importante » : la séance ressort alors dans l'historique. **Ctrl + Entrée** enregistre sans quitter le clavier. « Annuler », la croix ou la touche Échap ferment le panneau ; si vous avez déjà saisi quelque chose, l'application demande confirmation avant de l'abandonner. Dès qu'une EVA est notée, l'onglet montre l'« Évolution de la douleur (EVA) » en courbe : une ligne « Avant », une ligne « Après ».

### Antécédents médicaux

À quoi ça sert : noter, une fois pour toutes, les appareils qui posent question chez un patient.

Dans « Nouveau patient » ou « Modifier la fiche », la section « Antécédents médicaux » liste les appareils (cardio-vasculaire, pulmonaire, digestif, urinaire, gynécologique, ORL, neurologique, ostéo-articulaire, endocrinien, sommeil et psychisme). Cochez ceux qui sont concernés et ajoutez un « Commentaire » si besoin ; un commentaire seul coche l'appareil. Sur la fiche, onglet « Résumé », les appareils cochés apparaissent avec leur commentaire, dans la section « Antécédents médicaux ». Tout praticien peut les renseigner.

La liste des appareils se personnalise comme les champs (section 12) : Configuration → « Antécédents médicaux ». Ajouter à une place, renommer, glisser ou ↑ ↓, « Masquer » / « Réafficher ». Chaque appareil indique sur combien de fiches il est coché, pour décider de ceux que l'on masque. Masquer ne supprime rien : ce qui a été noté reste.

Les anciens bilans par appareil des séances ont été repris : pour chaque appareil, la dernière note « À noter » est devenue l'antécédent du patient. Les alertes n'existent plus.

## 13. L'accueil et la fréquentation

L'« Accueil » donne l'état du cabinet d'un coup d'œil. En haut, des tuiles : « Séances ce mois-ci » (avec le mois dernier), et « Encaissé ce mois-ci ». En dessous : « Derniers patients vus » (un clic ouvre la fiche). Les boutons « Nouveau patient » et « Voir les patients » sont à portée de clic. Un remplaçant ne voit que ses propres séances et patients, sans encaissement ni factures.

L'« Accueil » affiche la carte « Fréquentation » : les « Séances du mois en cours » et les « Séances du mois dernier », chacune avec l'écart par rapport au même mois de l'année précédente, puis la courbe « Séances par mois » de l'année en cours. Sous « Comparer avec », cochez une ou plusieurs années passées pour les tracer en même temps ; « Voir les chiffres » donne le détail mois par mois. Ce sont des nombres de séances, jamais des montants.

La carte « Répartition des patients » montre les patients par tranche d'âge (0-5 ans, 5-20 ans, 20-40 ans, 40-60 ans, plus de 60 ans), en colonnes empilées par sexe ; « Voir les chiffres » donne le détail. Les patients archivés ne sont pas comptés ; un remplaçant ne voit que ses patients.

Le titulaire voit tout le cabinet et peut choisir un « Praticien » pour ne voir que ses séances. Un remplaçant ne voit que les siennes.

## 14. Statistiques

Le menu « Statistiques » détaille l'activité sur la période choisie (les « 12 derniers mois » par défaut, un raccourci ou les dates « Du » et « Au ») : les patients vus (une fois chacun, même vus plusieurs fois), le nombre de séances, les « Patients par tranche d'âge » (0-5, 5-20, 20-40, 40-60, plus de 60 ans), les « Patients par sexe » et les « Séances par type de consultation ». L'âge est celui du patient à sa dernière séance de la période ; les fiches sans date de naissance ou sans sexe sont comptées en « Non renseigné ». Ce sont des nombres, jamais des montants. Une ligne sans donnée (par exemple « Non renseigné » à 0) n'est pas affichée.

Le titulaire voit tout le cabinet et peut choisir un « Praticien » ; un remplaçant ne voit que ses séances.

## 15. Facturer et encaisser d'un geste

Sur une séance pas encore facturée, « Facturer et encaisser » (ouvert aussi à un remplaçant, pour ses propres séances) propose les quatre modes de règlement : un clic sur l'un d'eux émet la facture au tarif proposé (celui du type de consultation, sinon votre tarif habituel, avec l'adresse de la fiche) et note son règlement à la date du jour. Tout est fait en une fois, ou rien. Pour changer le montant ou l'adresse avant d'émettre, utilisez « Facturer » : le formulaire contient aussi le « Règlement » (l'un des quatre modes, à choisir : le patient règle à la séance, il n'y a pas de facture en attente). Une facture réglée porte la mention « Réglée le … · mode » sur la facture elle-même, à l'écran comme à l'impression, quel que soit le praticien. Une facture émise ne se modifie plus : seule une annulation la corrige. Le titulaire ouvre la facture et choisit « Annuler la facture » : elle est alors marquée « Annulée », sans avoir ni nouveau numéro. Elle garde son numéro (qui ne sert plus jamais), reste visible dans « Factures » et n'est plus comptée nulle part ; la séance redevient à facturer.

### Séance gratuite

Dans « Facturer », le choix « La séance est » propose « Payante » (le fonctionnement habituel) ou « Gratuite ». Pour une séance gratuite, « Pourquoi est-elle gratuite ? » permet de noter une raison (facultatif), puis « Enregistrer comme gratuite » : aucune facture n'est créée et aucun numéro n'est consommé. La séance reste dans l'onglet « Séances » du patient (« Gratuite · » devant son titre, la raison dans son détail) et compte dans les « Statistiques » et sur l'« Accueil », mais elle n'apparaît pas en « Comptabilité » (ni dans le nombre de séances, ni dans la carte « Séances et facturé », ni dans la « Rétrocession des remplaçants »). « Rendre payante » la remet au tarif habituel et efface la raison ; une séance déjà facturée ne peut pas devenir gratuite (annulez d'abord sa facture). Un remplaçant fait ce choix pour ses propres séances. La raison est une information interne : elle ne figure sur aucun document.

## 16. Menu latéral et patients récents

**Recherche (loupe ou Ctrl + K)** : depuis n'importe quel écran, la loupe en haut à droite, à côté de votre nom, ou `Ctrl + K` ouvre une fenêtre de recherche. Tapez quelques lettres : elle propose des patients, des factures (titulaire seulement : par numéro ou destinataire) et des actions (« Nouveau patient », « Comptabilité », « Personnaliser la fiche patient »…). Les flèches ↑ ↓ choisissent, « Entrée » ouvre, « Échap » (ou `Ctrl + K` de nouveau) ferme.

Le menu à gauche reste affiché pendant que vous faites défiler la page. En haut, « Rechercher un patient » : dès les premières lettres du nom ou du prénom, les patients trouvés s'affichent dessous ; un clic ouvre la fiche. La touche Entrée ouvre la fiche s'il n'y a qu'un résultat ; sinon elle ouvre la liste « Patients », filtrée par votre recherche (« Effacer la recherche » la retire). C'est la seule recherche de patient de l'application. Quand la recherche est vide, les « Patients récents » montrent les 5 derniers patients ouverts, le plus récent en premier, en un clic. Cette liste est propre à la session : elle est vidée à la déconnexion, pour que le remplaçant suivant ne voie pas les patients du précédent.

Viennent ensuite « Accueil », « Nouveau patient », « Patients » (avec le nombre de patients non archivés), « Factures », « Comptabilité », « Statistiques » et « Configuration ». « Factures », « Comptabilité » et « Configuration » sont réservées au titulaire : un remplaçant ne les voit pas. Il n'y a qu'une fiche ouverte à la fois.

## 17. Exporter un compte rendu en PDF

Dans l'historique d'un patient, ouvrez une séance qui a un compte rendu et choisissez « Compte rendu en PDF » : la page « Compte rendu » reprend l'en-tête de votre cabinet, le patient, la date, le type de consultation, le motif et le texte. « Enregistrer en PDF » ou « Imprimer » pour le remettre. C'est un document médical, à ne transmettre qu'avec le consentement du patient. Un remplaçant peut aussi l'exporter.

## 18. Documents d'un patient

Sur la fiche d'un patient, dans l'onglet « Documents et liens », la section « Documents » garde ses PDF et ses images (PNG, JPEG, GIF, WebP) : ordonnance, radio, courrier… « Joindre un document… » ouvre le choix du fichier ; « Rattacher à » permet de le lier à l'une de ses séances (« Le patient » sinon). Chaque fichier est limité à 10 Mo, et un fichier qui n'est pas vraiment un PDF ou une image est refusé.

« Ouvrir » le montre dans le lecteur de Windows (une copie temporaire, effacée à la fermeture de l'application) ; « Renommer » change son nom (l'extension est conservée) ; « Retirer » l'efface définitivement. Un remplaçant ne renomme et ne retire que ses propres documents.

Les documents sont rangés dans les données de l'application, avec les dossiers : ils sont donc dans chaque sauvegarde chiffrée et reviennent avec la restauration. Ils alourdissent les sauvegardes : évitez les fichiers inutilement gros. Archiver un patient garde ses documents ; la suppression définitive d'un patient les efface avec lui, sans pouvoir les récupérer. Si vous supprimez une séance, ses documents restent attachés au patient.

## 19. Liens entre fiches

Sur une fiche, dans l'onglet « Documents et liens », la section « Liens et proches » relie ce patient à d'autres : « Ajouter un lien », choisissez ce qu'est l'autre fiche (« Parent », « Enfant », « Conjoint », « Frère ou sœur », « Recommandé par » ou « A recommandé »), cherchez-la par son nom, puis « Ajouter le lien ». Le lien apparaît sur les deux fiches, vu de chacune : relier Noa à Alix comme « Parent » montre « Enfant : Noa » sur la fiche d'Alix. De même, « Recommandé par » sur la fiche d'un patient montre « A recommandé » sur celle de l'autre. Cliquez sur un nom pour passer à l'autre fiche ; « Retirer le lien » l'enlève des deux fiches, qui, elles, ne changent pas.

Quand un patient a un parent lié, « Facturer » propose « Adresser la facture à » ce parent : la facture est à son nom et porte son adresse, et nomme toujours l'enfant. Rien du lien lui-même (famille, recommandation) n'est écrit sur la facture.

Les anciens champs « Responsable légal » ne se saisissent plus : remplacez-les par un lien « Parent ». Ce qui avait été saisi est conservé, affiché dans « Liens et proches », et sert encore de destinataire proposé tant qu'aucun parent n'est lié. La suppression définitive d'un patient efface aussi ses liens ; archiver le garde.
