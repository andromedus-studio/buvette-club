# Buvette Club — Fianchetto du Roi

**Version 2.3.0 déployée sur [GitHub Pages](https://andromedus-studio.github.io/buvette-club/)** · Aucune release GitHub créée pour cette version · Voir [CHANGELOG.md](CHANGELOG.md).

**[Consulter la page des tests effectués et leurs limites](https://andromedus-studio.github.io/buvette-club/tests.html)**

Application web pour les ventes en espèces de la buvette du club : catalogue, variantes, stocks, achats, dépenses, bilan et rapports imprimables.

## Démarrage

Conserver `index.html`, `caisse.js`, `sync-core.js`, `sync-caisse.js`, `tournoi.js`, `rapport-comptable.js` et le dossier `icone/` ensemble. Pour un essai local, exécuter `python -m http.server 8080`, puis ouvrir http://localhost:8080. L’application est configurée pour Firebase : pour un essai isolé, utiliser une copie sans connexion aux services partagés ou un émulateur explicitement configuré avec des données fictives. En exploitation, servir les fichiers en HTTPS et autoriser le domaine dans Firebase Authentication.

La connexion Google et les accès existants restent dans le même projet Firebase. Les nouvelles ventes utilisent **Firestore**, avec un document par produit, variante, mouvement, rapport et reçu d’opération. Realtime Database est conservée pour la reprise des anciennes données.

Voir **[FIREBASE.md](FIREBASE.md)** pour les services, les règles `firestore.rules`, le premier administrateur et l’activation de la caisse partagée. Les règles et la bascule ne sont pas déployées automatiquement par ces travaux.

## Tenir la caisse

1. Dans **Bilan → Définir le fond initial**, saisir les espèces présentes au début de la journée. Le fond est distinct des recettes et ne constitue pas un bénéfice.
2. Pour une vente directe, sélectionner le produit puis « Payant » : elle est enregistrée immédiatement. Pour une commande, le bouton « Payé » enregistre immédiatement tous ses articles.
3. Les consommations offertes diminuent le stock sans augmenter la caisse. Le réapprovisionnement modifie le stock ; saisir séparément son coût dans « Dépense libre ». La carte du club est choisie par défaut ; sélectionner « Espèces de la caisse » pour une dépense réglée en espèces.
4. Le montant attendu est : **fond initial + entrées en espèces − sorties en espèces**.
5. À la clôture, compter réellement les espèces. Indiquer une observation en cas d’écart. Le rapport conserve le fond, le montant attendu, le montant compté, l’écart et l’observation.
6. Après clôture, les stocks sont conservés et la nouvelle caisse commence à zéro. Définir le fond de la nouvelle journée, y compris si une partie des espèces est conservée.

Le solde de la journée représente les recettes moins les dépenses enregistrées. Il ne représente pas une marge comptable complète (le coût du stock initial n’est pas calculé). Les dépôts, retraits, inscriptions et prix sont gérés dans Bilan. Le comptage par coupures n’est pas proposé.

## Images des produits

Le choix d’images charge à chaque ouverture la liste du dossier `icone/` de la branche `main` du dépôt GitHub public. Ajouter les fichiers image dans ce dossier puis attendre la publication GitHub Pages avant de les sélectionner. La liste nécessite l’accès à l’API GitHub : en cas de panne ou de limite de requêtes, fermer puis rouvrir le choix pour réessayer. Les images ajoutées au dépôt peuvent apparaître avant leur publication sur le site.

## Stocks et variantes

Dans Produits, un prix doit être positif ou nul avec au plus deux décimales ; un stock doit être un entier positif ou nul. Les champs vides ou invalides sont refusés. Lors de l'ajout de la première variante, le prix et le stock du produit lui sont transférés. Les variantes suivantes commencent avec un stock nul : répartir les quantités selon les articles réellement disponibles.

La suppression d'une variante demande confirmation. Si c'est la dernière, son prix et son stock sont conservés sur le produit redevenu simple ; sinon, son stock est retiré et doit être réparti au préalable si nécessaire.

Dans Inventaire, choisir précisément la variante lors du réapprovisionnement, par exemple **Soda — Fanta**. La quantité doit être un entier positif ; une date future est refusée pour les achats et les dépenses. Une date laissée vide correspond au jour courant. L’achat augmente le stock sans enregistrer de dépense ; l’annulation de cet achat le diminue.

Pour un produit absent, choisir **Créer un produit**, puis indiquer son nom, son prix de vente et la quantité à ajouter. Cette création est réservée à l’administrateur ou au mode local. Pour un produit « à la commande », choisir **Passer en stock suivi** pour suivre le produit entier et ajouter la quantité, ou **Laisser à la commande** pour annuler ce réapprovisionnement sans rien modifier. Les stocks déjà enregistrés, y compris ceux des autres variantes, sont conservés et deviennent visibles lors du passage en stock suivi. Une vente ou un panier qui dépasse le stock suivi est refusé.

## Rapports

L’onglet **En cours**, accessible aux responsables et administrateurs, affiche un rapport provisoire sans clôturer ni archiver la journée. Il comprend les opérations locales en attente, qui restent à confirmer par la synchronisation. Les rapports clôturés se consultent dans **Rapports** ; le bouton d’impression permet aussi de demander un PDF au navigateur.

Le résultat de la buvette correspond aux ventes moins les dépenses enregistrées et les anciens achats portant un montant ; les inscriptions et prix du tournoi sont présentés séparément. Le classement « Best-seller » compte les ventes payantes, tandis que les offres figurent dans les tableaux de détail et de stock. Les ruptures enregistrées peuvent rester visibles après réapprovisionnement ; les anciennes ventes sans historique de stock et les ajustements manuels ne permettent pas toujours de les reconstituer.

## Synchronisation et file d’attente

Les ventes simultanées sont acceptées sans bloquer l’écran. Chaque opération rejoint une **file persistante par utilisateur et par caisse**, avant retour à l’interface. Les montants et stocks affichés localement incluent les opérations en attente ; leur statut reste visible jusqu’à confirmation.

Chaque opération met à jour uniquement les documents concernés dans une transaction Firestore. Par exemple, une vente de café écrit son mouvement, le stock du café, la caisse et un reçu unique. Les autres produits et les rapports restent inchangés. Une commande de plusieurs produits est atomique : toutes ses lignes sont confirmées ensemble.

Les autres appareils connectés reçoivent automatiquement les documents modifiés, avec le délai du réseau, sans recharger la page. Les conflits techniques sont retentés automatiquement. Les reçus empêchent les doublons après une coupure, un rechargement ou deux envois du même onglet/compte.

Hors connexion, un poste déjà chargé peut continuer à enregistrer des opérations en attente. Elles sont envoyées à la reconnexion. **Ne pas effacer le stockage du navigateur tant que la file n’est pas vide.** Une vente en attente n’est pas encore confirmée dans la caisse partagée. Le démarrage entièrement hors connexion n’est pas garanti : les bibliothèques et la connexion initiale nécessitent Internet.

Un stock devenu insuffisant, une journée clôturée, un accès retiré ou une modification administrative incompatible sont des refus métier : l’opération reste visible **À vérifier**, avec possibilité de réessayer ou de la retirer après régularisation des espèces. Une annulation dépendant d’une vente non confirmée est refusée plutôt que de soustraire de l’argent à tort.

La clôture exige une connexion et une file locale vide. Si une vente distante modifie le bilan pendant la clôture, il faut recompter puis recommencer cette clôture. Les ventes simultanées ordinaires n’exigent pas de ressaisie. Demander aux bénévoles de vérifier leurs files avant de clôturer : un poste distant hors connexion peut avoir des opérations encore inconnues des autres postes.

Le mode local de secours reste limité à l’appareil, sans envoi automatique de ses données vers la caisse partagée. Il est distinct du mode connecté temporairement hors ligne, qui conserve sa file d’attente.

## Sauvegardes

À chaque clôture validée, le navigateur reçoit une demande de téléchargement JSON contenant l'état juste avant la clôture (mouvements de la journée, caisse, stocks et rapports précédents). Autoriser les téléchargements et vérifier la présence du fichier dans Téléchargements. Une clôture partagée peut encore être refusée lors de sa confirmation serveur : contrôler l'état de synchronisation.

Dans **Admin → Sauvegarde** :

- **Exporter JSON** : conserver catalogue, mouvements, fond, caisse et rapports. Effectuer un export avant toute restauration et après chaque journée.
- **Restaurer JSON** : sélectionner le fichier et confirmer le remplacement de l’état complet. Les accès Google ne sont pas inclus. L’import applique des contrôles de structure et de montants ; il ne remplace pas un contrôle comptable du fichier.
- **Exporter CSV** : télécharger les mouvements de la journée active pour un tableur. Les rapports archivés restent consultables et imprimables en PDF dans Rapports.

Les exports contiennent les adresses des vendeurs lorsqu’elles sont enregistrées ; les conserver dans un emplacement approprié.

## Évolutions du dépôt

- [PR #1](https://github.com/andromedus-studio/buvette-club/pull/1) : chargement dynamique des images du catalogue.
- [PR #2](https://github.com/andromedus-studio/buvette-club/pull/2) : correction des conflits d’ordre du catalogue.
- [PR #3](https://github.com/andromedus-studio/buvette-club/pull/3) : clarification du message des opérations à vérifier.
- [PR #4](https://github.com/andromedus-studio/buvette-club/pull/4) : création de produits et choix du suivi des stocks, validation des quantités et dates.
- [PR #5](https://github.com/andromedus-studio/buvette-club/pull/5) : validation des produits et variantes, confirmation des suppressions et améliorations mobiles.
- [PR #6](https://github.com/andromedus-studio/buvette-club/pull/6) : rapport en cours et rapports archivés : le best-seller classe les produits par nombre d’articles vendus ; les offres restent détaillées dans le rapport. Sur petit écran, les cartes de synthèse passent sur une colonne.
- [PR #7](https://github.com/andromedus-studio/buvette-club/pull/7) : préparation de la version 2.3.0 et mise à jour du changelog.
- [PR #8](https://github.com/andromedus-studio/buvette-club/pull/8) : actualisation du README et des instructions de vérification.

Les modifications fusionnées dans `main` sont publiées automatiquement sur GitHub Pages après un déploiement réussi. Les règles Firestore sont déployées séparément.

## Vérification

Consulter la [page des tests effectués](https://andromedus-studio.github.io/buvette-club/tests.html) pour les résultats documentés et leurs limites.

Avec Node.js, lancer les huit suites de tests de logique :

```sh
npm test
```

Elles couvrent notamment la caisse, la synchronisation simulée, les paiements, les ruptures, les rapports, l’ordre du catalogue, l’inventaire et les produits.

Les tests d’intégration Firebase nécessitent Java 17+, les dépendances (`npm install`) et un émulateur Firestore local :

```sh
npm run test:firebase
```

Le script cible le projet fictif `demo-buvette` et lance l’émulateur avec les règles du dépôt. Vérifier que les ports configurés dans `firebase.json` sont libres et qu’aucun service existant ne sera utilisé avant de le lancer. Ces tests ne valident pas la connexion Google, les règles déployées ni le comportement en production.

Les essais historiques sur émulateur et navigateur ont couvert certains échanges entre postes. Ils ne constituent pas une validation complète des rôles réels, des pannes réseau, du dialogue d’impression ou de l’impression papier.

## Publication

GitHub Pages publie automatiquement les fichiers de la branche `main`, y compris le dossier `icone/`. Vérifier que le déploiement a réussi. Avant exploitation, suivre [FIREBASE.md](FIREBASE.md), vérifier les règles et la configuration propres à l’environnement, puis tester la connexion Google et les comptes autorisés. La fusion d’une PR ne déploie pas les règles Firestore.
