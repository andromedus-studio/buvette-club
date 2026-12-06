# Historique des versions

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
