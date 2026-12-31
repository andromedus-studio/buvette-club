# Historique des versions

## 2.3.0 — non publiée

- Images des produits : chargement dynamique du catalogue d’images depuis le dépôt ([PR #1](https://github.com/andromedus-studio/buvette-club/pull/1)).
- Synchronisation : message clarifié pour les opérations à vérifier ([PR #3](https://github.com/andromedus-studio/buvette-club/pull/3)).
- Inventaire : création de produits, choix du suivi de stock pour les articles à la commande et validation des quantités et dates ([PR #4](https://github.com/andromedus-studio/buvette-club/pull/4)).
- Rapport en cours et archives : classement du best-seller sur les ventes payantes ; cartes de synthèse sur une colonne à 380 px ou moins ([PR #6](https://github.com/andromedus-studio/buvette-club/pull/6)).
- Les modifications de produits et de navigation mobile proviennent de la [PR #5](https://github.com/andromedus-studio/buvette-club/pull/5) ; les corrections d’ordre du catalogue de la [PR #2](https://github.com/andromedus-studio/buvette-club/pull/2).

- Produits : refus des prix et stocks vides ou invalides, confirmation avant suppression d'une variante et conservation du prix et du stock lors du passage entre produit simple et première ou dernière variante.
- Navigation mobile : affichage des onglets sur deux lignes pour éviter le défilement horizontal sur petit écran.
- Suppression des produits et variantes : ne plus refuser l'opération lorsque seul leur ordre interne diffère ; les autres modifications restent contrôlées.
- Ajout d'une correction manuelle des positions du catalogue pour les administrateurs, avec contrôle des modifications concurrentes. Voir [ORDRE-CATALOGUE.md](ORDRE-CATALOGUE.md).

## 2.2.0 — 11 décembre 2026

- Rapport et suivi en cours : recettes et dépenses de la buvette, classement des ventes et tableau de stocks pour préparer les prochaines éditions.
- Inventaire visuel avec alertes de stock par produit et variante.
- Nouvel onglet Produits réservé aux administrateurs et navigation réorganisée.
- Adaptations de la navigation, des tableaux et des formulaires aux petits écrans.
- Détail du contrôle de caisse conservé dans les rapports clôturés.

## 2.1.4 — 8 décembre 2026

### Nouveau module `tournoi.js` (chargé après `sync-caisse.js`)
- **Pôle Tournoi** : inscriptions et prix en argent enregistrés séparément du bar (détail obligatoire), même caisse de fond. Réservé au rôle responsable.
- **Bilan** : deux blocs « 🍺 Bar / Buvette » (recettes, sorties, net) et « 🏆 Tournoi » (inscriptions, prix, net) ; ligne « Divers » pour les retraits/dépôts, hors recettes et dépenses du bar.
- **Cadre unique de saisie dans le Bilan** : type de mouvement au menu déroulant (Inscription / Prix / Retrait de caisse / Dépôt en caisse) + détail + montant. Garde-fou : impossible de retirer plus que les espèces disponibles (fond + caisse).
- **Annulation** des nouveaux types de mouvements (depot, retrait, inscription, prix) avec remise de caisse dans le bon sens.
- **Rapport de journée** : nouvelles sections « 🏆 Tournoi — inscriptions & prix » et « 💳 Divers — dépôts / retraits de caisse » (détail horodaté, totaux, nets). Le solde du jour inclut les flux tournoi ; les dépôts/retraits restent hors solde d'exploitation.

### Dépense libre payée par carte
- Case à cocher **« 💳 Payé par CB »** dans le cadre Dépense libre : la dépense est enregistrée et visible dans le bilan, mais **la caisse n'est pas déduite** (carte du club ≠ espèces). Le contrôle de caisse de clôture reste exact.
- Badge **« 💳 CB »** affiché sur ces mouvements dans l'historique du bilan.

### Historique du bilan
- **Icônes des produits** (images du dossier `icone/`) affichées sur les ventes et achats, variante incluse (ex : Mars, Nutella).
- Appariement des lignes par **identifiant de mouvement** (via `data-annuler-mvt`) : icônes et badges restent sur la bonne ligne même avec les séparateurs de jour.

### Corrections
- **Inversion des boutons** dans `dialogCaisse` (`caisse.js`) : « Valider » à gauche, « Annuler » à droite, pour toutes les pop-ups (encaissement, fond de caisse, clôture).
- **Date du jour en heure locale** (remplacement de `aujourdhui`) : plus de décalage UTC sur les saisies entre minuit et 1h du matin, qui basculaient sur la veille.
- `verifierImport` (`caisse.js`) : les types `inscription`, `prix`, `depot`, `retrait` sont acceptés dans les restaurations JSON.

### Notes techniques
- Aucun changement des règles Firestore : les responsables peuvent déjà créer/supprimer ces mouvements ; les vendeurs ne voient pas les panneaux (`peut('responsable')`).
- Les nouveaux mouvements passent par le même chemin de synchro (file d'attente, transaction, reçus, centimes) : rien à modifier côté `sync-core.js` ni `sync-caisse.js`.
- Saisies antérieures au correctif horodatage (ex : course du 7 déc à 12h00) conservent leur date d'origine ; les annuler et les ressaisir les replace sur le bon jour.
- À reporter plus tard si besoin dans le README : formule du montant attendu = fond initial + ventes + inscriptions − achats − dépenses espèces − prix versés − retraits + dépôts (les dépenses CB ne réduisent pas les espèces attendues).

## 2.0.0 — 6 décembre 2026

- Ventes simultanées par transactions Firestore ciblées sur les mouvements, les stocks concernés et la caisse.
- File persistante par utilisateur et par caisse, reprise après coupure/rechargement et reçus empêchant les doublons.
- Actualisation automatique des sessions connectées et affichage des opérations en attente ou à vérifier.
- Fond initial, montant remis, monnaie à rendre et clôture avec comptage réel et justification des écarts.
- Stockage des compteurs de caisse en centimes entiers et incréments atomiques.
- Réapprovisionnement par variante et contrôle du stock disponible.
- Exports JSON/CSV et restauration avec confirmation.
- Reprise explicite des anciennes données Realtime Database vers Firestore, sans effacement de la source.
- Règles d’accès Firestore et guide de configuration Firebase.
- Tests de logique, tests d’intégration sur émulateur et contrôle de deux sessions de navigateur.

### Vérification de la version

- `npm test` : tests de logique réussis ; inclut 100 ventes concurrentes simulées.
- `npm run test:firebase` : réussi sur les mêmes fichiers applicatifs avant préparation de ce répertoire ; 20 ventes sur deux appareils, reprise de file, idempotence, stock épuisé et droits d’accès.
- Deux navigateurs contre l’émulateur : propagation sans rechargement et récupération unique d’une vente hors connexion après rechargement.

### Activation

La publication du code ne publie pas les règles Firebase. Suivre `FIREBASE.md` et arrêter les anciennes sessions avant la reprise. Aucun déploiement Firebase ni envoi GitHub n’a été effectué pendant la préparation de cette version.
