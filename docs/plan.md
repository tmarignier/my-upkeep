# Plan de développement

La première version est construite en sept étapes. Chacune aboutit à quelque chose qui fonctionne et qui est testé, et fait l'objet de sa propre pull request. L'application est installée à la maison dès l'étape 2, encore presque vide, puis chaque étape y est publiée.

## Fonctionnalités clés

La V1 se concentre sur ce qui rend l'application utile au quotidien, dans cet ordre :

1. **Équipements et relevés de kilométrage** (étape 3).
2. **Plans d'entretien et calcul des échéances**, avec les modèles fournis, et le **tableau de bord** (étape 4).
3. **Interventions et historique** (étape 5) : à partir d'ici, l'application remplace le carnet d'entretien.
4. **Notifications sur le téléphone** (étape 6) : on est prévenu sans ouvrir l'application.

Les pièces jointes (étape 7) complètent l'historique. L'agenda et l'édition des modèles de plan passent après la V1 (voir [Après la première version](#après-la-première-version)).

## Étape 1 : socle et utilisateurs Home Assistant

Objectif : une application qui démarre sur la nouvelle pile, et qui sait qui est connecté.

- `package.json`, `tsconfig.json` (serveur) et configuration de l'interface, `vite.config.ts`, `.nvmrc`, avec les dépendances de la [politique de dépendances](architecture.md#politique-de-dépendances).
- Serveur Hono : `server/app.ts`, `server/index.ts`, configuration (`server/config.ts`), fichiers statiques compilés, en-têtes de sécurité, JSON obligatoire pour les écritures, `GET /api/health`.
- Base : better-sqlite3 + Kysely, mode WAL, `Migrator`, première migration avec la table `users` seulement, types dans `server/db-schema.ts`.
- Identité : middleware qui lit les en-têtes `X-Remote-User-*`, refuse les requêtes qui ne viennent pas du Supervisor dans l'add-on, crée la ligne `users` à la première visite ; `DEV_USER` et `ADMINS` en développement ; `GET /api/me`.
- Interface React + Vite : coquille de l'application, accueil « Bonjour Léa », chemins relatifs (`base: './'`), client Hono typé et TanStack Query.
- `npm run dev` (Hono et Vite ensemble), `npm run build`, `npm start`, `npm test` (Vitest), `npm run typecheck`.
- Intégration continue : typecheck et tests sur chaque pull request.

Terminé quand : `npm run dev` affiche l'accueil avec le nom de l'utilisateur simulé, une requête sans en-têtes d'identité reçoit 401, `/api/me` indique si l'utilisateur est administrateur, et `npm test` et `npm run typecheck` passent.

## Étape 2 : installation à la maison

Objectif : l'application, encore presque vide, tourne en permanence sur le serveur Home Assistant, comme garde-manger. L'installer tôt vérifie dans les vraies conditions ce que le développement ne peut que simuler : l'identité transmise par l'ingress, l'image Alpine avec le module natif better-sqlite3, et la publication. Chaque étape suivante est publiée et utilisée à la maison dès sa fusion.

- Sur le modèle de garde-manger : `Dockerfile` (image `node:24-alpine`, dépendances de production seulement, module natif better-sqlite3), `repository.yaml`, dossier `home-assistant/my-upkeep/` (`config.yaml`, `DOCS.md`, `CHANGELOG.md`, icône), workflow `release.yml`, script `addon:local`, vérification de cohérence des versions.
- `config.yaml` : slug `my_upkeep`, ingress seulement (aucun port exposé), icône du panneau, `backup: cold`, option `admins`.
- Vérifier sur le vrai serveur les en-têtes `X-Remote-User-*` et l'adresse du Supervisor, depuis le navigateur et depuis l'application Home Assistant de l'iPhone.
- Dépôt GitHub public et image publiée sur `ghcr.io`.
- Guide d'installation (`docs/installation.md`) et guide de publication (`docs/publication.md`), sur le modèle de garde-manger.

Terminé quand : l'add-on s'installe depuis la boutique de Home Assistant à côté de garde-manger, redémarre seul avec le serveur, survit à une restauration de sauvegarde, et chaque membre de la famille l'ouvre depuis l'application Home Assistant de son téléphone et y voit « Bonjour » suivi de son propre nom ; un administrateur listé dans les options est reconnu comme tel.

## Étape 3 : équipements et relevés

Objectif : saisir le parc de la maison.

- Types et familles d'équipement (`shared/equipment.ts`).
- Équipements : ajout, modification, archivage, suppression ; liste regroupée par famille, avec les archivés à part.
- Relevés de kilométrage : saisie rapide depuis la fiche, refus d'un relevé inférieur au précédent sauf correction explicite, liste des relevés, suppression.
- Fiche d'un équipement : informations, dernier relevé.

Terminé quand : toutes les voitures, vélos et équipements de la maison sont saisis, avec un premier relevé pour chaque véhicule.

## Étape 4 : plans d'entretien et échéances

Objectif : savoir ce qui arrive à échéance.

- Calcul des échéances et des états dans `server/schedule.ts`, logique pure, testée sur tous les cas du [calcul des échéances](architecture.md#calcul-des-échéances) : date, kilométrage, premier des deux, tâche ponctuelle, fin de mois, rythme insuffisant, relevé ancien, report.
- Tâches d'entretien : ajout, modification, suppression, report, point de départ pour une tâche jamais faite.
- Modèles : migration des modèles fournis (`server/builtin-templates.ts`), application d'un modèle à la création d'un équipement avec choix des tâches à garder. Pas d'écran d'édition des modèles en V1 : on ajuste le plan de chaque équipement.
- Tableau de bord : tâches en retard puis bientôt dues, triées par urgence ; échéances incertaines signalées.
- Fiche d'un équipement : ses tâches avec leur état et leur prochaine échéance.

Terminé quand : le tableau de bord montre des échéances justes pour tout le parc, vérifiées à la main sur deux véhicules et deux équipements de la maison.

## Étape 5 : interventions et historique

Objectif : noter ce qui a été fait.

- Intervention : date, kilométrage (qui crée un relevé), description, tâches couvertes, coût, prestataire.
- Pièces et consommables, avec suggestions des références déjà utilisées sur l'équipement.
- Historique de l'équipement, avec le total des coûts par année.
- Modification et suppression, qui recalculent les échéances et retirent le relevé créé par l'intervention.
- Depuis le tableau de bord, « Noter l'intervention » ouvre le formulaire avec la tâche déjà cochée.
- Saisie des interventions passées connues (carnets, factures) pour partir d'échéances justes.

Terminé quand : une vraie intervention est notée depuis le téléphone et l'échéance de la tâche couverte se décale comme prévu. La V1 est alors utilisable au quotidien, sans rappels.

## Étape 6 : notifications par Home Assistant

Objectif : être prévenu sans ouvrir l'application.

- Vérifier d'abord, sur le vrai serveur, les points marqués « à vérifier » dans l'[intégration à Home Assistant](architecture.md#intégration-à-home-assistant) : chemin du panneau pour le lien de la notification, fuseau horaire du conteneur.
- `homeassistant_api: true` et client `server/home-assistant.ts`, avec faux serveur Home Assistant pour les tests.
- Choix du téléphone par chaque membre, notification de test.
- Tâche quotidienne : calcul des états, notifications des changements d'état, mémoire des envois, rattrapage après un arrêt.
- Réglage de l'heure de la tâche quotidienne (administrateur).

Terminé quand : chaque membre reçoit une notification de test, puis une vraie notification d'échéance le matin prévu, sans doublon le lendemain.

## Étape 7 : pièces jointes

Objectif : garder les factures et les photos avec les interventions.

- Envoi, vérification du type par les premiers octets, stockage dans `ATTACHMENTS_DIR`, lecture et suppression.
- Réduction des photos dans le navigateur avant l'envoi.
- Prise de photo directe depuis l'iPhone (`<input type="file" accept="image/*,application/pdf" capture>`).
- Taille du dossier des pièces jointes dans les réglages.

Terminé quand : la facture d'une vraie intervention est photographiée depuis le téléphone et relue sur l'ordinateur, et une sauvegarde de Home Assistant la contient.

## Après la première version

Les idées de la section « Plus tard » des [fonctionnalités](fonctionnalites.md) sont reprises une par une, selon l'usage réel, chacune dans sa pull request.

### Étape 8 : pièces du véhicule (version 1.1.0)

Objectif : suivre à part les pièces qui s'usent à leur rythme ou selon la saison (pneus hiver, chaîne de vélo, plaquettes de frein).

- Tables `components` et `component_mounts`, colonne `component_id` des tâches (migration `007-components`).
- Kilomètres d'une pièce, comptés seulement quand elle est montée (`server/component-mileage.ts`, logique pure et testée), utilisés pour les échéances de ses tâches (voir [Pièces du véhicule](architecture.md#pièces-du-véhicule)).
- Pièces : ajout, modification, archivage, suppression ; pose et dépose, avec dépose d'autres pièces au même moment ; historique des poses.
- Fiche de l'équipement : section « Pièces », avec l'état, les km et les tâches de chaque pièce ; le formulaire de tâche choisit ce qu'elle concerne.
- Tableau de bord, intervention et notifications nomment la pièce de la tâche.

Terminé quand : les pneus hiver et été de la voiture sont saisis avec leurs dates de pose, le changement de saison se note en un geste, et l'échéance de remplacement des pneus hiver ne compte que leurs kilomètres.

### Autres candidats

- **Capteurs dans Home Assistant** : ils réutilisent le client de l'étape 6.
- **Agenda** : choix de l'agenda par l'administrateur parmi les entités `calendar.*`, événement créé quand une tâche passe à « bientôt », mémoire des événements créés. Avant de le construire, choisir la façon de contourner la [contrainte des événements non modifiables](architecture.md#agenda) (API WebSocket pour un agenda local, ou flux `.ics`).
- **Édition des modèles de plan** par l'administrateur.
