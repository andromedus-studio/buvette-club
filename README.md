# Buvette Club — Fianchetto du Roi

**Version 2.2.0 — 11 décembre 2026** · Voir [CHANGELOG.md](CHANGELOG.md).

Application web pour les ventes en espèces de la buvette du club : catalogue, variantes, stocks, achats, dépenses, bilan et rapports imprimables.

## Démarrage

Conserver `index.html`, `caisse.js`, `sync-core.js`, `sync-caisse.js` et le dossier `icone/` ensemble. Pour un essai local, exécuter `python -m http.server 8080`, puis ouvrir http://localhost:8080. En exploitation, servir les fichiers en HTTPS et autoriser le domaine dans Firebase Authentication.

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

## Dernières modifications — 6 décembre 2026

- Ajout du fond initial et du montant d’espèces attendu.
- Vente directe et commande enregistrées immédiatement, sans écran de calcul de monnaie.
- Clôture avec comptage réel, justification des écarts et archivage du contrôle dans le rapport imprimable.
- Ventes simultanées par transactions Firestore ciblées ; relance automatique des conflits techniques sans refus général de la vente.
- File d’attente persistante sans blocage de l’écran, reprise à la reconnexion/rechargement, isolation par compte et protection contre les doublons.
- Écoutes en temps réel pour actualiser toutes les sessions connectées.
- Règles Firestore, guide de configuration et reprise explicite des anciennes données.
- Conservation des refus métier pour vérification et contrôle des clôtures concurrentes.
- Réapprovisionnement par variante et contrôle du stock avant validation des ventes et paniers.
- Stockage de la caisse et du fond en centimes entiers côté Firestore, incréments atomiques et saisies de caisse contrôlées.
- Export JSON, restauration avec confirmation et export CSV protégé contre les formules de tableur.
- Identification du vendeur sur les nouveaux mouvements synchronisés.
- Ajout des tests de logique `test-caisse.cjs` et de ce README.

## Vérification

Avec Node.js :

```sh
node --check caisse.js
node test-caisse.cjs
node test-sync.cjs
node test-paiements.cjs
```

Les tests d’intégration Firebase se lancent avec Java 17+, `npm install`, puis `npm run test:firebase`. Ils utilisent uniquement l’émulateur local `demo-buvette`, jamais les données de production.

Les tests de logique couvrent la caisse, les variantes, les écarts, la file hors connexion, l’ordre d’envoi, la reprise après rechargement, l’isolation des comptes et une saturation du stockage. Le modèle partagé vérifie notamment 100 ventes concurrentes, les doublons, les écritures ciblées, le stock épuisé et une clôture concurrente.

Le test Firebase utilise le véritable SDK avec l’émulateur et les règles fournies : deux vendeurs simultanés, actualisation des deux sessions, reprise de file, idempotence, dernière unité de stock et restrictions d’accès. Ces tests ont réussi. Deux sessions de navigateur ont aussi été contrôlées contre l’émulateur : vente avec monnaie à rendre, propagation sans rechargement, file hors connexion, rechargement et confirmation unique. Les deux sessions retrouvaient 26 mouvements, une caisse de 13 € et un stock de 17 cafés. Aucun résultat de test ne remplace un essai du domaine et de la connexion Google de production.

## Publication de cette version

Ce répertoire est une copie de publication **2.2.0**. Il ne contient ni dépôt Git, ni dépendances installées, ni journaux de test, ni données locales de caisse.

Pour un envoi par l’interface GitHub, déposer les fichiers et le dossier `icone/` à la racine du dépôt, sans le dossier parent `buvette-club-v2.2.0`. Aucun envoi distant ni tag Git n’a été créé pendant la préparation.

Avant exploitation : installer les règles fournies, publier tous les fichiers, activer explicitement la reprise selon [FIREBASE.md](FIREBASE.md), puis vérifier la connexion Google et deux comptes autorisés sur le domaine de production.

## Modifications locales - 10 décembre 2026

- Dépenses payées par défaut par carte du club ; choix explicite des espèces.
- Annulation des achats et dépenses CB sans modification des espèces, avec restitution du stock pour les achats.
- Indication CB dans le détail des rapports et conservation du mode choisi lors des actualisations.
- Tests des paiements, annulations, variantes et opérations synchronisées sur émulateur.

- Rapport de clôture : tableau horodaté des ventes ou offres ayant épuisé un produit ou une variante pendant la période, même en cas de réapprovisionnement ultérieur. Les stocks non suivis sont exclus. Les anciennes ventes sans historique de stock ne permettent pas de reconstituer une rupture fiable ; un ajustement manuel peut également rendre l’information incertaine. L’heure est celle de l’appareil de vente.

- Rapport comptable : total des ventes de produits moins dépenses enregistrées et anciens achats avec montant ; inscriptions et prix du tournoi séparés ; ventes et offres détaillées article par article. Ce résultat simple ne représente pas une marge sur les articles vendus, car les stocks initiaux et finaux ne sont pas valorisés. Les anciens rapports sont calculés à partir de leurs mouvements archivés.
- Vente directe et commande : les boutons « Payant » et « Payé » enregistrent immédiatement les articles, sans écran de monnaie à rendre.
- Menu « En cours » : aperçu provisoire du rapport de la journée ouvert aux responsables et administrateurs, actualisé avec les mouvements, imprimable sans clôturer ni archiver la journée. Les opérations locales en attente de confirmation y figurent.
- À la clôture : téléchargement d'une sauvegarde JSON de l'état juste avant clôture, réimportable depuis Admin → Sauvegarde. La restauration remplace les données courantes et recrée les identifiants des mouvements en caisse partagée.
- Réapprovisionnement : seule la quantité est saisie ; le coût doit être enregistré séparément dans « Dépense libre ». Le rapport calcule les ventes moins les dépenses, en conservant également les anciens achats ayant un montant.
