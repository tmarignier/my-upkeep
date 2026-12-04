# Plan de développement

La première version est construite en huit étapes. Chacune aboutit à quelque chose qui fonctionne et qui est testé, et fait l'objet de sa propre pull request. L'application est installée à la maison dès l'étape 5, pour être utilisée avant d'ajouter les rappels.

## Étape 1 : socle et comptes, repris de garde-manger

Objectif : une application qui démarre, avec les comptes de la famille.

- Copier depuis garde-manger : `package.json`, `tsconfig.json`, `tsconfig.client.json`, `.nvmrc`, le serveur HTTP (`server.ts`, `router.ts`, `http.ts`, `static.ts`), la base et ses migrations, les comptes et les sessions (`auth.ts`, `users.ts`, `account-routes.ts`), les écrans d'installation, de connexion, de compte et de gestion des comptes, et leurs tests.
- Renommer : `garde-manger` devient `my-upkeep` (base `my-upkeep.db`), port par défaut 3001.
- Retirer tout ce qui concerne les produits et les courses.
- Nouvelle première migration : tables `users` et `sessions` seulement.
- Écran d'accueil vide après connexion.

Terminé quand : `npm run dev` lance l'application, l'administrateur crée un compte pour un autre membre qui se connecte, et `npm test` et `npm run typecheck` passent.

## Étape 2 : équipements et relevés

Objectif : saisir le parc de la maison.

- Types et familles d'équipement (`shared/equipment.ts`).
- Équipements : ajout, modification, archivage, suppression ; liste regroupée par famille, avec les archivés à part.
- Relevés de kilométrage : saisie rapide depuis la fiche, refus d'un relevé inférieur au précédent sauf correction explicite, liste des relevés, suppression.
- Fiche d'un équipement : informations, dernier relevé.

Terminé quand : toutes les voitures, vélos et équipements de la maison sont saisis, avec un premier relevé pour chaque véhicule.

## Étape 3 : plans d'entretien et échéances

Objectif : savoir ce qui arrive à échéance.

- Calcul des échéances et des états dans `server/schedule.ts`, logique pure, testée sur tous les cas du [calcul des échéances](architecture.md#calcul-des-échéances) : date, kilométrage, premier des deux, tâche ponctuelle, fin de mois, rythme insuffisant, relevé ancien, report.
- Tâches d'entretien : ajout, modification, suppression, report, point de départ pour une tâche jamais faite.
- Modèles : migration des modèles fournis (`server/builtin-templates.ts`), application d'un modèle à la création d'un équipement avec choix des tâches à garder, écran d'administration des modèles.
- Tableau de bord : tâches en retard puis bientôt dues, triées par urgence ; échéances incertaines signalées.
- Fiche d'un équipement : ses tâches avec leur état et leur prochaine échéance.

Terminé quand : le tableau de bord montre des échéances justes pour tout le parc, vérifiées à la main sur deux véhicules et deux équipements de la maison.

## Étape 4 : interventions et historique

Objectif : noter ce qui a été fait.

- Intervention : date, kilométrage (qui crée un relevé), description, tâches couvertes, coût, prestataire.
- Pièces et consommables, avec suggestions des références déjà utilisées sur l'équipement.
- Historique de l'équipement, avec le total des coûts par année.
- Modification et suppression, qui recalculent les échéances et retirent le relevé créé par l'intervention.
- Depuis le tableau de bord, « Noter l'intervention » ouvre le formulaire avec la tâche déjà cochée.
- Saisie des interventions passées connues (carnets, factures) pour partir d'échéances justes.

Terminé quand : une vraie intervention est notée depuis le téléphone et l'échéance de la tâche couverte se décale comme prévu.

## Étape 5 : installation à la maison

Objectif : l'application tourne en permanence sur le serveur Home Assistant, comme garde-manger.

- Reprendre de garde-manger : `Dockerfile`, `repository.yaml`, dossier `home-assistant/my-upkeep/` (`config.yaml`, `DOCS.md`, `CHANGELOG.md`, icône), workflows `ci.yml` et `release.yml`, script `addon:local`, vérification de cohérence des versions.
- Adapter `config.yaml` : slug `my_upkeep`, port 3001, icône du panneau, `backup: cold`.
- Manifeste web et icônes pour l'écran d'accueil de l'iPhone.
- Dépôt GitHub public et image publiée sur `ghcr.io`.
- Guide d'installation (`docs/installation.md`) et guide de publication (`docs/publication.md`), sur le modèle de garde-manger.

Terminé quand : l'add-on s'installe depuis la boutique de Home Assistant à côté de garde-manger, redémarre seul avec le serveur, survit à une restauration de sauvegarde, et la famille l'a sur ses téléphones.

## Étape 6 : pièces jointes

Objectif : garder les factures et les photos avec les interventions.

- Envoi, vérification du type par les premiers octets, stockage dans `ATTACHMENTS_DIR`, lecture et suppression.
- Réduction des photos dans le navigateur avant l'envoi.
- Prise de photo directe depuis l'iPhone (`<input type="file" accept="image/*,application/pdf" capture>`).
- Taille du dossier des pièces jointes dans les réglages.

Terminé quand : la facture d'une vraie intervention est photographiée depuis le téléphone et relue sur l'ordinateur, et une sauvegarde de Home Assistant la contient.

## Étape 7 : notifications par Home Assistant

Objectif : être prévenu sans ouvrir l'application.

- Vérifier d'abord, sur le vrai serveur, les points marqués « à vérifier » dans l'[intégration à Home Assistant](architecture.md#intégration-à-home-assistant) : chemin du panneau pour le lien de la notification, fuseau horaire du conteneur.
- `homeassistant_api: true` et client `server/home-assistant.ts`, avec faux serveur Home Assistant pour les tests.
- Choix du téléphone par chaque membre, notification de test.
- Tâche quotidienne : calcul des états, notifications des changements d'état, mémoire des envois, rattrapage après un arrêt.
- Réglage de l'heure de la tâche quotidienne (administrateur).

Terminé quand : chaque membre reçoit une notification de test, puis une vraie notification d'échéance le matin prévu, sans doublon le lendemain.

## Étape 8 : agenda

Objectif : voir les échéances dans l'agenda de la famille.

- Choix de l'agenda par l'administrateur parmi les entités `calendar.*`.
- Création d'un événement quand une tâche passe à « bientôt », mémoire des événements créés.
- Essai avec un agenda local puis, si l'intégration est configurée, avec Google Agenda.
- Bilan de la [contrainte des événements non modifiables](architecture.md#agenda) après quelques semaines d'usage, et décision sur la suite.

Terminé quand : une échéance proche apparaît dans l'agenda choisi, une seule fois.

## Après la première version

Les idées de la section « Plus tard » des [fonctionnalités](fonctionnalites.md) sont reprises une par une, selon l'usage réel. Les capteurs dans Home Assistant sont les premiers candidats : ils réutilisent le client de l'étape 7.
