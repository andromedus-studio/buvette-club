# Vérification des fonctionnalités - 10 décembre 2026

Version examinée : dépôt GitHub b2fb5c3c8391974bb2bd116b6348941c6b058ef3 (module tournoi 2.1.4). Contrôles de code et tests sur données fictives, sans navigateur ni examen visuel. Aucune modification des données réelles.

## Résultats

- Ventes, variantes, quantités, offres, achats et annulations : tests de logique réussis pour les scénarios automatisés.
- Caisse : fond et total remis à zéro après clôture confirmée dans l'émulateur ; rapport conservant 61 € avant clôture ; propagation vérifiée sur un second poste. Écart de comptage justifié testé en local.
- Inscriptions et prix : calcul et annulation testés en local. L'ensemble des parcours tournoi n'a pas été testé en conditions réelles.
- Synchronisation : 20 ventes par deux comptes, 100 opérations simulées, file hors ligne, reprise, idempotence et concurrence sur une dernière unité testés. Aucun double comptage constaté dans ces scénarios.
- Achats et dépenses : CB par défaut, espèces disponibles ; contrôle des annulations et du stock d'une variante, localement et sur émulateur pour la CB.
- Accès : lecture anonyme, modification du prix et élévation de rôle par un vendeur refusées dans l'émulateur. La configuration et les règles réellement déployées dans Firebase ne sont pas connues.
- Rapports : calcul et archivage testés ; rendu PDF/impression, restauration complète, démarrage totalement hors ligne et migration d'une vraie base n'ont pas été vérifiés durant cet audit.

## Défaut corrigé

L'annulation d'une dépense marquée cb: true ajoutait son montant aux espèces, alors que le paiement d'origine n'avait pas diminué la caisse. Cela peut expliquer un montant restant après un scénario comprenant une annulation CB ; le cas de l'utilisateur n'est pas confirmé. La correction traite les achats et dépenses CB sans toucher aux espèces lors de leur annulation. Les anciennes écritures ne sont pas modifiées automatiquement.

## Point de sécurité à traiter

Les règles Firestore du dépôt permettent à un utilisateur ayant le rôle vendeur d'augmenter directement caisseCentimes et revision sans créer de mouvement. Ce contournement a été reproduit sur l'émulateur à l'aide d'un compte vendeur, sans passer par l'interface. Les règles ne garantissent pas l'intégrité comptable face à un client modifié. Une correction complète nécessite de lier et valider côté serveur chaque opération à ses mouvements, stocks et montants. Les règles de production n'ont pas été inspectées.

## Limites d'exploitation

Les données en attente sur un appareil hors ligne sont inconnues des autres : vérifier toutes les files avant de clôturer. Les dépenses et achats CB influencent le solde d'exploitation mais pas les espèces. Les tests ne valident pas la connexion Google réelle, les règles réellement publiées, l'imprimante ou l'ergonomie mobile.

## Lancer les tests

npm install, puis npm test et npm run test:firebase avec Java installé. Les tests utilisent uniquement le projet fictif demo-buvette dans l'émulateur.
