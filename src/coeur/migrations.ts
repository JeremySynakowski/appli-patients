/**
 * Migrations du schéma, dans l'ordre. La version d'une base est le nombre de
 * migrations qu'elle a reçues. Une migration publiée ne se modifie plus : on en
 * ajoute une à la suite.
 */
export const migrations: readonly string[] = [
  "CREATE TABLE reglage (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)",
  `CREATE TABLE patient (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    prenom TEXT NOT NULL,
    date_naissance TEXT NOT NULL,
    adresse TEXT NOT NULL,
    code_postal TEXT NOT NULL,
    ville TEXT NOT NULL,
    telephone TEXT NOT NULL,
    email TEXT NOT NULL,
    profession TEXT NOT NULL,
    antecedents TEXT NOT NULL,
    responsable_nom TEXT NOT NULL,
    responsable_prenom TEXT NOT NULL,
    responsable_telephone TEXT NOT NULL
  )`,
  `CREATE TABLE seance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL REFERENCES patient (id),
    date TEXT NOT NULL,
    motif TEXT NOT NULL,
    compte_rendu TEXT NOT NULL
  );
  CREATE INDEX seance_par_patient ON seance (patient_id, date)`,
  // Une facture garde sa propre copie de tout : elle survit à l'effacement du dossier.
  `CREATE TABLE facture (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    annee INTEGER NOT NULL,
    rang INTEGER NOT NULL,
    numero TEXT NOT NULL UNIQUE,
    date_emission TEXT NOT NULL,
    praticien TEXT NOT NULL,
    destinataire TEXT NOT NULL,
    patient TEXT NOT NULL,
    libelle TEXT NOT NULL,
    montant_centimes INTEGER NOT NULL,
    mention_tva TEXT NOT NULL,
    patient_id INTEGER REFERENCES patient (id) ON DELETE SET NULL,
    seance_id INTEGER REFERENCES seance (id) ON DELETE SET NULL,
    UNIQUE (annee, rang)
  )`,
  // Un avoir est une facture qui en annule une autre ; une facture n'est annulée qu'une fois.
  `ALTER TABLE facture ADD COLUMN annule_id INTEGER REFERENCES facture (id);
  CREATE UNIQUE INDEX facture_annulee_une_fois ON facture (annule_id) WHERE annule_id IS NOT NULL`,
  // Un règlement porte sur la totalité d'une facture : au plus un par facture.
  `CREATE TABLE reglement (
    facture_id INTEGER PRIMARY KEY REFERENCES facture (id),
    date TEXT NOT NULL,
    mode TEXT NOT NULL
  )`,
  "ALTER TABLE patient ADD COLUMN archive INTEGER NOT NULL DEFAULT 0",
  // Les comptes. Le numéro 1 est le titulaire : il reprend le code existant et les séances déjà saisies.
  `CREATE TABLE utilisateur (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    code_empreinte TEXT NOT NULL,
    actif INTEGER NOT NULL DEFAULT 1
  );
  INSERT INTO utilisateur (id, nom, code_empreinte)
    SELECT 1, '', valeur FROM reglage WHERE cle = 'code_empreinte';
  DELETE FROM reglage WHERE cle = 'code_empreinte';
  ALTER TABLE seance ADD COLUMN praticien_id INTEGER REFERENCES utilisateur (id);
  UPDATE seance SET praticien_id = 1`,
  // Antécédents découpés : l'ancien bloc unique devient les antécédents médicaux.
  `ALTER TABLE patient RENAME COLUMN antecedents TO antecedents_medicaux;
  ALTER TABLE patient ADD COLUMN antecedents_chirurgicaux TEXT NOT NULL DEFAULT '';
  ALTER TABLE patient ADD COLUMN antecedents_traumatiques TEXT NOT NULL DEFAULT '';
  ALTER TABLE patient ADD COLUMN antecedents_familiaux TEXT NOT NULL DEFAULT '';
  ALTER TABLE patient ADD COLUMN traitements TEXT NOT NULL DEFAULT '';
  ALTER TABLE patient ADD COLUMN nom_naissance TEXT NOT NULL DEFAULT '';
  ALTER TABLE patient ADD COLUMN sexe TEXT NOT NULL DEFAULT ''`,
  // Les types de consultation. Sans tarif propre, le tarif par défaut est proposé.
  `CREATE TABLE type_seance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    tarif_centimes INTEGER,
    position INTEGER NOT NULL,
    actif INTEGER NOT NULL DEFAULT 1
  );
  INSERT INTO type_seance (nom, position) VALUES
    ('Adulte', 1), ('Enfant', 2), ('Bébé', 3), ('Femme enceinte', 4),
    ('Post-partum', 5), ('Fertilité', 6), ('Douleurs pelviennes', 7);
  ALTER TABLE seance ADD COLUMN type_id INTEGER REFERENCES type_seance (id)`,
  // La facture garde qui a fait la séance, même si celle-ci est effacée ensuite.
  `ALTER TABLE facture ADD COLUMN praticien_id INTEGER REFERENCES utilisateur (id);
  UPDATE facture SET praticien_id =
    COALESCE((SELECT s.praticien_id FROM seance s WHERE s.id = facture.seance_id), 1)`,
  // Le nom du remplaçant, figé sur la facture de sa séance ; vide pour une séance du titulaire.
  "ALTER TABLE facture ADD COLUMN remplacant TEXT NOT NULL DEFAULT ''",
  // L'heure, la douleur (EVA) avant et après, et le repère « séance importante » : tous facultatifs.
  `ALTER TABLE seance ADD COLUMN heure TEXT NOT NULL DEFAULT '';
  ALTER TABLE seance ADD COLUMN eva_avant INTEGER;
  ALTER TABLE seance ADD COLUMN eva_apres INTEGER;
  ALTER TABLE seance ADD COLUMN importante INTEGER NOT NULL DEFAULT 0`,
  // Les champs ajoutés par le titulaire (sans type : sur la fiche patient) et leurs valeurs,
  // effacées avec la fiche ou la séance qui les porte.
  `CREATE TABLE champ (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type_id INTEGER REFERENCES type_seance (id),
    libelle TEXT NOT NULL,
    nature TEXT NOT NULL,
    choix TEXT NOT NULL,
    position INTEGER NOT NULL,
    masque INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE valeur_patient (
    patient_id INTEGER NOT NULL REFERENCES patient (id) ON DELETE CASCADE,
    champ_id INTEGER NOT NULL REFERENCES champ (id),
    valeur TEXT NOT NULL,
    PRIMARY KEY (patient_id, champ_id)
  );
  CREATE TABLE valeur_seance (
    seance_id INTEGER NOT NULL REFERENCES seance (id) ON DELETE CASCADE,
    champ_id INTEGER NOT NULL REFERENCES champ (id),
    valeur TEXT NOT NULL,
    PRIMARY KEY (seance_id, champ_id)
  )`,
  // Le taux de rétrocession de chaque remplaçant sur ce qu'il encaisse, en pourcents (70 par défaut).
  "ALTER TABLE utilisateur ADD COLUMN retrocession_pourcent INTEGER NOT NULL DEFAULT 70",
  // Les remises en banque de chèques et d'espèces : un règlement ne figure que dans une remise.
  `CREATE TABLE remise (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL
  );
  ALTER TABLE reglement ADD COLUMN remise_id INTEGER REFERENCES remise (id)`,
  // Le modèle de compte rendu de chaque type de consultation : du texte avec des {repères} à remplir.
  "ALTER TABLE type_seance ADD COLUMN modele TEXT NOT NULL DEFAULT ''",
  // Le bilan par appareil : la liste que le titulaire adapte (un appareil se masque, ne se supprime pas),
  // et, par séance, une case, une note et un marqueur « alerte » pour chacun. Effacé avec sa séance.
  `CREATE TABLE appareil (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    position INTEGER NOT NULL,
    masque INTEGER NOT NULL DEFAULT 0
  );
  INSERT INTO appareil (nom, position) VALUES
    ('Cardio-vasculaire', 1), ('Pulmonaire', 2), ('Digestif', 3), ('Urinaire', 4),
    ('Gynécologique', 5), ('ORL', 6), ('Neurologique', 7), ('Ostéo-articulaire', 8),
    ('Endocrinien', 9), ('Sommeil et psychisme', 10);
  CREATE TABLE bilan (
    seance_id INTEGER NOT NULL REFERENCES seance (id) ON DELETE CASCADE,
    appareil_id INTEGER NOT NULL REFERENCES appareil (id),
    coche INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    alerte INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (seance_id, appareil_id)
  )`,
  // Les documents (PDF, images) d'un patient, et facultativement d'une séance : dans la base elle-même,
  // donc dans chaque sauvegarde et chaque restauration. Effacés avec le patient ; la séance effacée, ils
  // restent au patient.
  `CREATE TABLE document (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL REFERENCES patient (id) ON DELETE CASCADE,
    seance_id INTEGER REFERENCES seance (id) ON DELETE SET NULL,
    praticien_id INTEGER NOT NULL REFERENCES utilisateur (id),
    nom TEXT NOT NULL,
    taille INTEGER NOT NULL,
    ajoute_le TEXT NOT NULL,
    contenu BLOB NOT NULL
  )`,
  // Les liens entre fiches. « source <nature> cible » : « parent » (la source est un parent de la cible),
  // « recommande » (la source a recommandé la cible), « conjoint » et « fratrie » (sans sens : la plus
  // petite fiche d'abord). Effacés avec l'une ou l'autre fiche.
  `CREATE TABLE lien (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id INTEGER NOT NULL REFERENCES patient (id) ON DELETE CASCADE,
    cible_id INTEGER NOT NULL REFERENCES patient (id) ON DELETE CASCADE,
    nature TEXT NOT NULL,
    CHECK (source_id <> cible_id),
    UNIQUE (source_id, cible_id, nature)
  )`,
  // Le bilan à trois états : « RAS » s'ajoute à « à noter » (case, note ou alerte). Un appareil sans ligne
  // n'a pas été examiné. Les bilans déjà saisis ne changent pas : une ancienne case cochée vaut « à noter ».
  "ALTER TABLE bilan ADD COLUMN ras INTEGER NOT NULL DEFAULT 0",
  // Les appareils (cardio-vasculaire, pulmonaire…) deviennent des antécédents de la fiche patient : une case et un
  // commentaire par appareil, plutôt qu'un bilan à chaque séance. On reprend, pour chaque patient et chaque appareil,
  // la dernière note « à noter » des anciens bilans. La table `bilan` est conservée telle quelle, mais n'est plus lue.
  `CREATE TABLE antecedent_appareil (
    patient_id INTEGER NOT NULL REFERENCES patient (id) ON DELETE CASCADE,
    appareil_id INTEGER NOT NULL REFERENCES appareil (id),
    coche INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (patient_id, appareil_id)
  );
  INSERT INTO antecedent_appareil (patient_id, appareil_id, coche, note)
    SELECT s.patient_id, b.appareil_id, 1, b.note FROM bilan b JOIN seance s ON s.id = b.seance_id
    WHERE b.ras = 0 AND s.id = (
      SELECT s2.id FROM bilan b2 JOIN seance s2 ON s2.id = b2.seance_id
      WHERE s2.patient_id = s.patient_id AND b2.appareil_id = b.appareil_id AND b2.ras = 0
      ORDER BY s2.date DESC, s2.id DESC LIMIT 1
    )`,
  // Annuler une facture ne crée plus d'avoir : elle porte la date de son annulation, reste en base (son numéro ne sert
  // plus) et sort de toutes les listes et de la comptabilité. Les avoirs déjà émis deviennent de telles annulations ;
  // leurs lignes restent, jamais affichées.
  `ALTER TABLE facture ADD COLUMN annulee_le TEXT;
  UPDATE facture SET annulee_le = (SELECT a.date_emission FROM facture a WHERE a.annule_id = facture.id)
    WHERE id IN (SELECT annule_id FROM facture WHERE annule_id IS NOT NULL)`,
  // Une séance peut être gratuite : elle n'est jamais facturée, ne compte pas en comptabilité, mais reste dans
  // les séances du patient et les statistiques. Le commentaire dit pourquoi ; il n'est jamais sur une facture.
  `ALTER TABLE seance ADD COLUMN gratuite INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE seance ADD COLUMN motif_gratuite TEXT NOT NULL DEFAULT ''`,
];
