# Configurer Firebase pour Buvette Club v2

Le projet existant **buvette-club** peut être conservé. Ne supprimer ni l’ancienne Realtime Database ni la collection des accès.

## Services utilisés

| Service | Rôle |
| --- | --- |
| Authentication / Google | Connexion des bénévoles |
| Cloud Firestore, base `(default)` | Accès, ventes, stocks, caisse et reçus des opérations |
| Realtime Database / `buvette/etat` | Lecture ponctuelle pour reprendre les données de l’ancienne version |

Le site reste un site statique. Aucun serveur Node.js ni Cloud Function n’est nécessaire au fonctionnement de cette version. Node.js sert uniquement aux tests et aux commandes de configuration.

## 1. Connexion Google

Dans la console Firebase du projet :

1. Ouvrir **Authentication → Sign-in method** et activer **Google** si nécessaire.
2. Dans **Authentication → Settings → Authorized domains**, vérifier le domaine exact du site. Ajouter `localhost` pour un essai local si nécessaire.
3. Conserver la configuration publique `firebaseConfig` du fichier `index.html`. Une clé API Firebase de configuration publique ne remplace pas les règles d’accès.

## 2. Firestore et premier administrateur

Utiliser la base Firestore **`(default)`** existante du projet, en mode natif. Il n’est pas nécessaire de créer un second projet.

Les accès existants sont conservés dans **`acces`**. Chaque document porte l’adresse Google **en minuscules** comme identifiant, par exemple :

```text
acces
└── prenom@example.org
    └── role: "admin"
```

Les valeurs acceptées sont `admin`, `responsable` et `vendeur`. Si aucun administrateur n’existe, créer ce premier document directement dans la console Firebase. Les ajouts suivants se font dans **Admin → Accès au site** dans l’application.

Les règles requièrent un compte Google avec adresse vérifiée et une entrée dans `acces`. Le rôle mémorisé par le navigateur ne suffit pas à autoriser une écriture serveur.

## 3. Installer les règles

Le fichier **`firestore.rules`** est fourni avec l’application. Il protège les nouvelles collections et la collection des accès.

- Vendeur : lecture de la caisse, création des ventes/offerts, diminution des stocks et augmentation des recettes.
- Responsable : gestion des stocks, des achats/dépenses, des annulations et des clôtures/rapports.
- Administrateur : catalogue, reprise des données et gestion des accès.
- Les reçus d’opérations sont immuables pour empêcher leur réutilisation comme une nouvelle opération.

Dans **Firestore → Rules**, installer ces règles puis publier. Si le projet contient déjà des règles pour d’autres applications, intégrer les nouveaux blocs au fichier existant et conserver les autres règles utiles.

Une autre possibilité, avec Firebase CLI installé et un compte autorisé :

```sh
firebase deploy --only firestore:rules --project buvette-club
```

**Cette commande n’a pas été exécutée pendant le développement.** Les tests utilisent uniquement le projet local fictif `demo-buvette` dans l’émulateur.

`firestore.indexes.json` fournit une exemption d’indexation pour le contenu `value` des documents `donnees`. Les écoutes lisent cette collection sans filtre : aucun index composé n’est nécessaire à l’application. Cette exemption évite d’indexer inutilement les détails des rapports. L’intégrer aux exemptions existantes si le projet est partagé.

## 4. Basculer les données une seule fois

1. Arrêter les ventes et fermer l’ancienne version sur **tous** les appareils. Une ancienne version continuerait à écrire dans Realtime Database et ne verrait pas les nouvelles ventes Firestore.
2. Publier les fichiers `index.html`, `caisse.js`, `sync-core.js`, `sync-caisse.js` et le dossier `icone/` ensemble.
3. Se connecter avec un compte administrateur.
4. Cliquer sur **Activer la caisse partagée** et confirmer la reprise.
5. L’application télécharge une sauvegarde JSON, lit `buvette/etat`, copie catalogue, variantes, mouvements, fond et rapports vers une nouvelle caisse Firestore, puis publie le pointeur de la caisse active.
6. Ouvrir la nouvelle version sur tous les postes. Ils utilisent automatiquement la même caisse active.

La reprise est publiée seulement après la copie complète. Deux administrateurs qui lanceraient la reprise au même moment ne remplacent pas le pointeur déjà créé. Une copie abandonnée peut rester dans Firestore ; elle n’est pas active. Les anciennes données Realtime Database ne sont pas effacées ni mises à jour par la v2.

## Organisation créée automatiquement

```text
acces/{adresse-google-en-minuscules}
buvette_config/principale
  caisseId: identifiant de la caisse active
  schema: 2
buvette_caisses/{caisseId}
  schema: 2
  donnees/
    meta                 caisse/fond en centimes entiers, journée et révision
    p_{id}               un produit
    v_{produit}~{id}      une variante et son stock
    m_{id}               un mouvement
    r_{id}               un rapport de clôture
    o_{id}               reçu immuable d’une opération confirmée
```

Il ne faut pas créer manuellement ces documents : le bouton de reprise le fait. La collection `acces` reste la source des autorisations.

Une vente de café écrit seulement son mouvement, le stock du café, le montant de caisse et son reçu. Une commande de plusieurs produits est confirmée en une seule transaction. Les autres produits et les rapports ne sont pas réécrits. Les compteurs de caisse sont enregistrés en centimes entiers et incrémentés atomiquement pour éviter les erreurs d’arrondi et les remplacements de totaux concurrents.

## Temps réel et file d’attente

Tous les postes écoutent les documents de la même caisse. Une vente confirmée actualise automatiquement les autres sessions, avec le délai du réseau, sans rechargement. Firestore relance automatiquement une transaction si un document a changé pendant son traitement. En cas de contention prolongée ou de coupure, la file locale retente l’envoi.

La file est persistée dans le stockage du navigateur **avant** d’annoncer la prise en compte locale. Chaque opération possède un identifiant unique. Le reçu est créé dans la même transaction que les montants et stocks : un renvoi après coupure ou rechargement ne double pas la vente.

Le compte connecté et la caisse identifient la file. Un autre bénévole connecté sur le même navigateur ne reprend pas les ventes du compte précédent. Les onglets d’un même compte partagent les éléments de file ; les envois éventuellement dupliqués restent sans double comptage grâce au reçu.

Ne pas effacer les données du navigateur tant qu’une opération reste en attente. L’export de la file permet de conserver son contenu pour une régularisation manuelle ; ce fichier n’est pas réimporté automatiquement comme une sauvegarde d’état.

Une opération refusée pour stock insuffisant, accès retiré ou journée clôturée est conservée et affichée **À vérifier**. Elle ne s’affiche pas comme confirmée. Un responsable doit régulariser les espèces déjà encaissées si nécessaire.

La clôture exige une connexion et aucune opération locale en attente. Elle refuse un bilan devenu périmé par une autre vente. Un appareil distant hors connexion peut toujours avoir des ventes non envoyées : faire confirmer aux bénévoles que leurs files sont vides avant de clôturer.

## Contrôle après installation

- Ouvrir deux appareils avec deux comptes autorisés.
- Vendre simultanément le même produit : les deux mouvements et les deux recettes doivent apparaître sur les deux postes.
- Couper la connexion d’un poste déjà chargé : enregistrer deux ventes, constater la mention en attente, puis reconnecter et vérifier leur confirmation unique.
- Recharger un poste ayant des ventes en attente : elles doivent revenir dans sa file.
- Vérifier qu’un vendeur ne peut pas modifier les prix ni les accès.
- Vérifier le fond initial et la clôture sur un événement d’essai avant utilisation en tournoi.

Surveiller les quotas de lectures, écritures et stockage Firestore dans la console. L’ouverture d’une session charge les données de la caisse, puis l’écoute reçoit les documents modifiés ; les rapports et reçus conservés augmentent progressivement ce volume.

Références : [transactions Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions), [écoutes en temps réel](https://firebase.google.com/docs/firestore/query-data/listen).
