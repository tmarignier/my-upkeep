# Architecture technique

## Objectifs

- **Même maison que garde-manger, autre socle** : même façon d'installer et de publier l'add-on, mêmes conventions de code, mais une stack technique propre, appuyée sur des bibliothèques éprouvées plutôt que sur du code maison.
- **TypeScript partout** : serveur, interface et tests.
- **Code en anglais** : noms, fichiers, routes, tables et commentaires. L'interface reste en français pour la famille.
- **Peu de dépendances, mais pas de roue réinventée** : serveur HTTP, accès à la base, validation et interface reposent sur des bibliothèques simples et largement utilisées ; chacune est justifiée.
- **Partagée** : tous les membres de la famille voient et modifient les mêmes équipements, avec leur compte Home Assistant.
- **Appuyée sur Home Assistant** pour ce qu'il sait déjà faire : notifications sur les téléphones (et agendas, après la V1).

## Vue d'ensemble

```
 iPhone (application HA)  ┐            Serveur Home Assistant OS (maison)
                          │   ┌───────────────────────────────────────────────┐
 Ordinateur (Home         ├──►│ Ingress ──► Add-on my-upkeep                  │
 Assistant, navigateur)   ┘   │   Serveur Node.js ──► SQLite (my-upkeep.db)   │
                              │        │          └─► pièces jointes (/data)  │
                              │        │ API REST de Home Assistant           │
                              │        ▼ (via le Supervisor)                  │
                              │   Home Assistant Core                         │
                              │     notify.mobile_app_* ──► téléphones        │
                              │     calendar.*          ──► agenda local      │
                              │                             ou Google Agenda  │
                              └───────────────────────────────────────────────┘
   réseau local de la maison, ou VPN (Tailscale) depuis l'extérieur
```

## Choix techniques

| Sujet | Choix |
|---|---|
| Langage | TypeScript, en mode strict ; Node.js exécute directement les fichiers `.ts` du serveur (suppression des types) |
| Serveur | Node.js 24 (LTS), [Hono](https://hono.dev) avec l'adaptateur `@hono/node-server` |
| Validation | [Zod](https://zod.dev), branché sur Hono par `@hono/zod-validator` ; schémas partagés dans `shared/` |
| Base de données | SQLite via [better-sqlite3](https://github.com/WiseLibs/better-sqlite3), en mode WAL, tables `STRICT` |
| Requêtes et migrations | [Kysely](https://kysely.dev), constructeur de requêtes typé, et son `Migrator` |
| Interface | [React](https://react.dev), compilée par [Vite](https://vite.dev) vers `public/` ; chargement des données avec TanStack Query et le client typé de Hono (`hc`). `index.html` est servi en `Cache-Control: no-cache` et les fichiers de `assets/` (noms contenant une empreinte) en cache permanent, pour qu'une mise à jour ne laisse jamais une page pointant vers des fichiers disparus |
| Mise en page | CSS responsive, pensée d'abord pour le mobile |
| Comptes | Utilisateurs de Home Assistant, transmis par l'ingress (voir [Utilisateurs et sécurité](#utilisateurs-et-sécurité)) |
| Tests | [Vitest](https://vitest.dev), pour le serveur et l'interface |
| Vérification des types | `tsc --noEmit` |
| Installation | Add-on Home Assistant, distribué par ce dépôt, accessible uniquement par l'ingress |

Ce qui reste comme garde-manger : la publication de l'add-on (image sur `ghcr.io`, workflows, versions, `CHANGELOG.md`), l'organisation de la documentation et les conventions de code. Ce qui change : tout le reste. Pas de code copié depuis garde-manger ; seuls `Dockerfile`, `repository.yaml` et les workflows de publication servent de modèle à l'étape 2.

Pourquoi ces choix :

- **Hono** plutôt qu'un serveur `node:http` écrit à la main : routes typées, middlewares fournis (fichiers statiques, en-têtes de sécurité, limite de taille de corps), aucune dépendance indirecte, et des tests d'API sans ouvrir de port (`app.request()`). Plus simple que Fastify pour une petite API familiale.
- **Kysely** plutôt qu'un ORM : on écrit toujours du SQL lisible, mais chaque colonne et chaque résultat est vérifié par TypeScript. Drizzle a été écarté pour garder le SQL au premier plan et éviter un outil de génération à côté.
- **better-sqlite3** plutôt que `node:sqlite` : pilote le plus utilisé de Node.js, pris en charge officiellement par Kysely ; `node:sqlite` est encore en cours de stabilisation dans Node.js 24. Coût : un module natif, avec des binaires précompilés pour l'image Alpine.
- **React et Vite** plutôt que du TypeScript sans framework : les écrans riches (fiche d'un équipement, plan d'entretien, historique filtré) s'écrivent beaucoup plus vite avec des composants, et Vite recharge l'interface à chaud en développement.
- **Zod** : un schéma décrit une fois chaque corps de requête et chaque réponse de Home Assistant, et en déduit le type TypeScript.

## Politique de dépendances

Peu de dépendances, mais pas de code maison là où une bibliothèque fiable existe. Une bibliothèque est ajoutée si elle évite d'écrire et de maintenir une quantité significative de code, si elle est stable, maintenue et largement utilisée, et si elle apporte peu de dépendances indirectes. Chaque ajout est noté ici avec sa raison, dans la même pull request.

Dépendances d'exécution :

| Bibliothèque | Raison |
|---|---|
| `hono`, `@hono/node-server` | Serveur HTTP, routes, middlewares, client typé pour l'interface |
| `zod`, `@hono/zod-validator` | Validation des données venues de l'extérieur, types déduits |
| `better-sqlite3` | Pilote SQLite |
| `kysely` | Requêtes typées et migrations |
| `react`, `react-dom` | Interface |
| `@tanstack/react-query` | Chargement, cache et mise à jour des données dans l'interface |

Dépendances de développement :

| Bibliothèque | Raison |
|---|---|
| `typescript` | Vérification des types |
| `@types/node`, `@types/react`, `@types/react-dom`, `@types/better-sqlite3` | Types |
| `vite`, `@vitejs/plugin-react` | Compilation et rechargement à chaud de l'interface |
| `vitest` | Tests |

Pas de bibliothèque pour les appels à Home Assistant (`fetch` intégré), ni pour les dates (fonctions maison testées, voir [Calcul des échéances](#calcul-des-échéances)), ni pour le routage de l'interface au départ (quelques écrans, routage par le fragment d'URL).

## Utilisateurs et sécurité

my-upkeep ne gère ni mot de passe ni session : la famille utilise ses comptes Home Assistant.

- **Identité** : quand une requête passe par l'ingress, le Supervisor de Home Assistant ajoute les en-têtes `X-Remote-User-Id`, `X-Remote-User-Name` (identifiant de connexion) et `X-Remote-User-Display-Name` de la personne connectée. Un middleware Hono les lit, crée ou met à jour la ligne `users` correspondante et rend l'utilisateur disponible pour la requête. Sans ces en-têtes, l'API répond 401.
- **Accès uniquement par l'ingress** : l'add-on n'expose aucun port. Le serveur n'accepte que les requêtes venant du Supervisor (adresse `172.30.32.2`) ; toute autre origine reçoit 403. Sans cette règle, n'importe qui sur le réseau pourrait forger les en-têtes d'identité.
- **Administrateurs** : la liste des administrateurs est une option de l'add-on (`admins`, liste d'identifiants de connexion Home Assistant), lue au démarrage dans `/data/options.json`. Les administrateurs règlent l'heure de la tâche quotidienne (puis, après la V1, l'agenda cible et les modèles de plan).
- **En développement** : hors add-on (sans `SUPERVISOR_TOKEN`), la variable `DEV_USER` simule l'utilisateur connecté et `ADMINS` remplace l'option de l'add-on. `DEV_USER` est ignorée dans l'add-on.
- **Requêtes d'écriture** en JSON obligatoire (415 sinon), pour se protéger des requêtes venues d'autres sites.
- Le **jeton du Supervisor** (`SUPERVISOR_TOKEN`) ne quitte jamais le serveur : l'interface ne parle qu'à l'API de my-upkeep, qui appelle Home Assistant.
- Chaque membre choisit seulement son propre téléphone pour les notifications.
- Les **envois de fichiers** font exception à la règle du JSON : ils exigent l'en-tête `X-My-Upkeep-Upload: 1`, qu'un autre site ne peut pas ajouter sans autorisation préalable du navigateur (CORS).
- Conséquence assumée : my-upkeep s'ouvre seulement depuis Home Assistant (application sur iPhone, navigateur sur ordinateur), pas directement dans Safari ni comme application autonome sur l'écran d'accueil.

## Modèle de données

Les noms des tables et colonnes sont en anglais, en `snake_case`. Dates de jour au format `YYYY-MM-DD`, instants en ISO 8601 UTC, booléens en `0`/`1`, montants en **centimes** (entiers), kilométrages en **km entiers**.

```
users                     membres de la famille, créés à leur première visite
  id, ha_user_id (unique, X-Remote-User-Id), username (X-Remote-User-Name),
  display_name, created_at, last_seen_at,
  notify_service (service de notification Home Assistant choisi, ex. 'mobile_app_iphone_de_lea', optionnel)

equipment                 véhicules et équipements suivis
  id, name, name_key (unique), kind (type, voir ci-dessous),
  brand, model, in_service_on (date de mise en service, optionnelle),
  has_odometer (compteur kilométrique), notes,
  archived_at (vendu ou mis au rebut, optionnel),
  created_by, created_at, updated_at

mileage_readings          relevés de kilométrage
  id, equipment_id, read_on (date), mileage,
  intervention_id (relevé créé par une intervention, optionnel, supprimé avec elle),
  user_id, created_at

maintenance_templates     modèles de plan d'entretien
  id, kind (type d'équipement auquel il s'applique), name, is_builtin, created_at

template_tasks            tâches d'un modèle
  id, template_id, position, name, interval_months, interval_km, notes

maintenance_tasks         tâches d'entretien d'un équipement
  id, equipment_id, position, name, notes,
  interval_months, interval_km          périodicité (l'une, l'autre ou les deux)
  due_on, due_mileage                   tâche ponctuelle (sans périodicité)
  baseline_on, baseline_mileage         point de départ tant qu'aucune intervention ne la couvre
  soon_days (défaut 30), soon_km (défaut 1000)   seuils de l'état « bientôt »
  snoozed_until (report, optionnel), archived_at
  component_id (pièce du véhicule concernée, optionnelle : ses km sont alors ceux de la pièce)

interventions             interventions réalisées
  id, equipment_id, done_on, mileage (optionnel), description,
  cost_cents (optionnel), provider (optionnel), user_id, created_at, updated_at

intervention_tasks        tâches couvertes par une intervention
  intervention_id, task_id (clé primaire composée)

intervention_parts        pièces et consommables d'une intervention
  id, intervention_id, position, name, reference, quantity (texte libre : « 4,5 L », « 2 »)

components                pièces d'un véhicule suivies à part (pneus hiver, chaîne, plaquettes)
  id, equipment_id, name, notes,
  archived_at (usée ou vendue, optionnel : ses tâches sortent des échéances),
  created_at, updated_at

component_mounts          périodes pendant lesquelles une pièce est montée
  id, component_id, mounted_on, mounted_mileage (km du véhicule, optionnel),
  removed_on, removed_mileage (vides tant qu'elle est montée), created_at

attachments               pièces jointes d'une intervention
  id, intervention_id, file_name, content_type, size_bytes,
  storage_key (nom du fichier sur disque, aléatoire), user_id, created_at

task_notifications        notifications déjà envoyées
  task_id, status ('soon' ou 'overdue'), due_key, user_id, sent_at
  (clé primaire : task_id, status, due_key, user_id)

calendar_events           échéances déjà inscrites dans l'agenda (après la V1)
  task_id, due_key, calendar_entity, event_date, created_at
  (clé primaire : task_id, due_key)

settings                  réglages de l'application
  key, value    ('calendar_entity', 'daily_run_hour', 'last_daily_run_on')
```

`due_key` identifie une échéance précise d'une tâche (sa date et son kilométrage d'échéance, par exemple `2027-03-12|75000`). Quand une intervention couvre la tâche, l'échéance suivante a une autre clé : elle pourra être notifiée et inscrite à son tour.

### Types d'équipement

Les types sont une liste fixe dans `shared/equipment.ts` (objet `as const`), chacun rattaché à une famille :

| Famille | Types |
|---|---|
| `vehicle` | `car`, `electric_car`, `motorcycle`, `scooter`, `other_vehicle` |
| `light_mobility` | `bike`, `ebike`, `kick_scooter` |
| `home` | `boiler`, `heat_pump`, `air_conditioner`, `fireplace`, `water_heater`, `washing_machine`, `dishwasher`, `smoke_detector`, `other_home` |
| `garden` | `lawn_mower`, `hedge_trimmer`, `chainsaw`, `power_tool`, `other_garden` |

Ajouter un type est un changement de code (et d'interface), pas une donnée saisie : la liste reste courte et chaque type peut avoir son icône et son modèle.

### Modèles fournis

Les modèles fournis sont insérés par une migration, avec `is_builtin = 1`. L'administrateur peut les modifier : une migration ultérieure n'écrase jamais un modèle existant, elle n'ajoute que des modèles nouveaux. Leur contenu, indicatif, est décrit dans `server/builtin-templates.ts` et relu avant la publication (périodicités à vérifier avec les carnets constructeurs et la réglementation en vigueur).

### Migrations

Migrations en TypeScript dans `server/migrations/` (`001-initial.ts`, `002-…`), chacune avec une fonction `up` écrite avec Kysely, appliquées au démarrage par le `Migrator` de Kysely (suivi dans la table `kysely_migration`). Chaque migration est inscrite dans `server/migrations/index.ts`, qui les liste dans l'ordre (pas de lecture du dossier au démarrage, pour que les tests et l'image utilisent la même liste). Une migration publiée n'est jamais modifiée. Le type de chaque table (`server/db-schema.ts`) est écrit à la main et mis à jour avec la migration qui la change.

## Calcul des échéances

Toute la logique est dans `server/schedule.ts`, sans HTTP ni SQLite, et testée seule. Elle reçoit une tâche, la dernière intervention qui la couvre, les relevés de l'équipement et la date du jour, et renvoie l'échéance et l'état.

**Point de départ.** La dernière intervention qui couvre la tâche (date et kilométrage). À défaut, `baseline_on` et `baseline_mileage`. À défaut, la date de mise en service ou la date de création de la tâche, et le premier relevé.

**Échéance par date.** Point de départ + `interval_months`. L'ajout de mois garde le jour, ramené au dernier jour du mois si besoin (31 janvier + 1 mois = 28 ou 29 février).

**Échéance par kilométrage.** Kilométrage de départ + `interval_km`. Sa **date estimée** se déduit du rythme moyen :

- rythme = (dernier relevé − premier relevé) / nombre de jours entre eux, sur les relevés des 12 derniers mois ;
- il faut au moins deux relevés espacés d'au moins 14 jours, sinon pas d'estimation ;
- date estimée = date du dernier relevé + (kilométrage d'échéance − dernier relevé) / rythme.

**Premier des deux.** Avec les deux périodicités, l'échéance retenue est la plus proche des deux dates (la date estimée pour les kilomètres). Les deux restent affichées.

**Tâche ponctuelle.** `due_on` et/ou `due_mileage`, avec la même règle du premier des deux. Une fois couverte par une intervention, elle est terminée.

**État.**

- `overdue` (en retard) : la date d'échéance est passée, ou le dernier relevé atteint le kilométrage d'échéance.
- `soon` (bientôt) : la date d'échéance est à moins de `soon_days` jours, ou il reste moins de `soon_km` km avant l'échéance.
- `ok` (à jour) : sinon.
- `snoozed_until` dans le futur ramène `soon` à `ok` jusqu'à cette date ; il n'efface jamais `overdue` dû au kilométrage.

**Incertitude.** Une échéance en kilomètres est `uncertain` si le dernier relevé a plus de 60 jours ou si le rythme ne peut pas être estimé. L'état reste calculé sur ce qu'on sait ; l'interface invite à saisir un relevé.

**Précisions retenues à l'implémentation.** Une échéance par date est en retard le lendemain de la date (le jour même, elle est « bientôt »). La date estimée d'une échéance en kilomètres compte pour « bientôt », pas pour « en retard » : seul le kilométrage atteint la rend en retard. Un report masque aussi une date dépassée, jamais un kilométrage atteint. Si l'intervention n'indique pas de kilométrage, celui du dernier relevé à sa date sert de point de départ. Le type `TaskSchedule` partagé est dans `shared/schedule.ts`.

### Pièces du véhicule

Une pièce (`component`) est rattachée à un équipement et peut être **montée** ou **stockée**. Ses kilomètres sont ceux parcourus par le véhicule pendant qu'elle était montée : `server/component-mileage.ts`, logique pure, transforme les relevés du véhicule et les périodes de pose en **relevés de la pièce** (km parcourus par la pièce) :

- un point à chaque pose, un à chaque relevé du véhicule pendant la pose, un à chaque dépose ;
- le kilométrage du véhicule à la pose ou à la dépose est celui saisi, à défaut le dernier relevé à cette date ; sans aucun des deux, la période ne compte pas ;
- tant que la pièce est stockée, un point à la date du jour : ses kilomètres sont connus et ne changent pas, l'échéance n'est donc pas incertaine pour autant.

Une tâche liée à une pièce (`component_id`) passe dans `computeSchedule` comme les autres, avec ces relevés de la pièce à la place de ceux du véhicule : périodicité, point de départ et seuil « bientôt » en km s'entendent en km de la pièce, et le rythme moyen tient compte des mois où elle est stockée. Le kilométrage d'une intervention étant celui du véhicule, c'est celui de la pièce à la date de l'intervention qui sert de point de départ. Les échéances par date ne dépendent pas de la pose (l'âge d'un pneu compte même au garage).

Monter une pièce peut en déposer d'autres le même jour (pneus été remplacés par les pneus hiver). Une pose n'est pas possible avant la dernière dépose, ni une dépose avant la pose ou à un kilométrage inférieur.

## Intégration à Home Assistant

### Accès à l'API

L'add-on déclare `homeassistant_api: true` dans `config.yaml`. Home Assistant lui fournit alors la variable `SUPERVISOR_TOKEN`, et l'API REST de Home Assistant est joignable à `http://supervisor/core/api`. Tous les appels passent par `server/home-assistant.ts`, un petit client `fetch` avec délai d'attente et journalisation des erreurs.

En développement, hors de Home Assistant, les variables `HA_API_URL` et `HA_TOKEN` (jeton d'accès longue durée créé dans le profil Home Assistant) permettent de tester contre le vrai serveur. Sans elles, l'intégration est désactivée et l'interface l'indique. Les tests utilisent un faux serveur Home Assistant démarré sur un port libre.

Une panne de Home Assistant ne bloque jamais l'application : les échéances restent affichées, et les envois manqués sont retentés à la tâche quotidienne suivante.

### Notifications

- La liste des téléphones vient de `GET /api/services` : les services du domaine `notify` dont le nom commence par `mobile_app_`.
- L'envoi passe par `POST /api/services/notify/<service>` avec un titre (« Clio : vidange »), un message (« À faire avant le 12 mars ou 75 000 km ») et un lien vers le panneau de l'add-on (`data.url`) pour ouvrir l'application d'un toucher. Le chemin du panneau dépend de l'identifiant de l'add-on attribué par Home Assistant : il est lu dans `/addons/self/info` du Supervisor, et le lien envoyé est `/hassio/ingress/<identifiant>` (dans `data.url` pour iOS et `data.clickAction` pour Android). À vérifier sur le vrai serveur : que ce lien ouvre bien l'application d'un toucher.
- Une notification est envoyée à chaque membre qui a choisi un téléphone, pour chaque tâche passée à `soon` ou `overdue` depuis la dernière tâche quotidienne, puis notée dans `task_notifications` pour ne pas la répéter. Au-delà de trois tâches nouvelles pour un même membre (par exemple à la première installation), une seule notification récapitulative est envoyée. Un envoi refusé n'est pas noté : il est retenté à la tâche quotidienne suivante.

### Agenda

Prévu après la première version (voir le [plan](plan.md#après-la-première-version)). La conception ci-dessous sert de point de départ.

- La liste des agendas vient de `GET /api/states` : les entités `calendar.*`. L'administrateur choisit celle à utiliser, ou aucune.
- Quand une tâche passe à `soon`, un événement journée entière est créé par `POST /api/services/calendar/create_event` (`summary`, `description`, `start_date`, `end_date` = lendemain), puis noté dans `calendar_events`.
- **Contrainte** : Home Assistant permet de créer un événement par ce service, mais pas de le modifier ni de le supprimer. Si une échéance déjà inscrite change de date (relevé de kilométrage, intervention saisie plus tard), l'ancien événement reste dans l'agenda. C'est pourquoi l'événement n'est créé qu'à l'état `soon`, quand la date est assez sûre. À réévaluer selon l'usage : un agenda local pourrait être mis à jour par l'API WebSocket de Home Assistant, et un flux `.ics` lu par l'intégration Remote Calendar éviterait le problème pour l'agenda de Home Assistant (mais pas pour Google Agenda).

### Tâche quotidienne

Un minuteur interne vérifie toutes les 15 minutes si la tâche du jour a été faite (`last_daily_run_on`) et si l'heure réglée (`daily_run_hour`, 9 h par défaut) est passée. Si non, il calcule les états de toutes les tâches et envoie les notifications (et, après la V1, crée les événements d'agenda). Ce fonctionnement rattrape naturellement une journée manquée (add-on arrêté, serveur redémarré). L'heure locale est celle de Home Assistant (variable `TZ` du conteneur, à vérifier pendant l'étape des notifications).

## Pièces jointes

- Envoi par `POST /api/interventions/:id/attachments`, un fichier par requête, corps brut (pas de `multipart`), avec `Content-Type` du fichier, nom dans l'en-tête `X-File-Name` (encodé en URI) et l'en-tête `X-My-Upkeep-Upload: 1`.
- Types acceptés : JPEG, PNG, WebP et PDF, vérifiés sur les premiers octets du fichier et pas seulement sur l'en-tête. 10 Mo au plus.
- Les photos sont réduites dans le navigateur avant l'envoi (2 000 pixels au plus sur le grand côté, JPEG qualité 0,8, via `canvas`) : quelques centaines de Ko par photo.
- Les fichiers sont écrits dans `ATTACHMENTS_DIR` (`/data/attachments` dans l'add-on) sous un nom aléatoire (`storage_key`), jamais sous le nom envoyé.
- Lecture par `GET /api/attachments/:id`, avec le type enregistré, `Content-Disposition` et `X-Content-Type-Options: nosniff`.
- Supprimer une intervention supprime ses pièces jointes, en base et sur disque.

## API

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/health` | État du serveur (sans utilisateur) |
| `GET` | `/api/me` | Utilisateur connecté : nom affiché, administrateur ou non, téléphone choisi |
| `GET` | `/api/dashboard` | Tâches en retard et bientôt dues, tous équipements confondus, triées par urgence |
| `GET` / `POST` | `/api/equipment` | Lister (`?archived=1` pour les archivés) ou ajouter des équipements ; l'ajout reçoit les tâches retenues du modèle (`tasks`), copiées dans le plan de l'équipement |
| `GET` / `PUT` / `DELETE` | `/api/equipment/:id` | Fiche (avec tâches, états et pièces), modification, suppression |
| `POST` | `/api/equipment/:id/archive` | Archiver ou désarchiver (`{ "archived": true }`) |
| `GET` / `POST` | `/api/equipment/:id/readings` | Relevés de kilométrage, ajout d'un relevé |
| `DELETE` | `/api/readings/:id` | Supprimer un relevé saisi à la main |
| `POST` | `/api/equipment/:id/tasks` | Ajouter une tâche d'entretien |
| `PUT` / `DELETE` | `/api/tasks/:id` | Modifier ou supprimer une tâche |
| `POST` | `/api/equipment/:id/components` | Ajouter une pièce, montée ou non (`mount`) |
| `PUT` / `DELETE` | `/api/components/:id` | Modifier ou supprimer une pièce (avec ses tâches) |
| `POST` | `/api/components/:id/archive` | Archiver ou désarchiver une pièce |
| `POST` | `/api/components/:id/mount`, `/api/components/:id/remove` | Monter (en déposant d'autres pièces : `removeIds`) ou déposer une pièce |
| `DELETE` | `/api/component-mounts/:id` | Supprimer une période de pose saisie par erreur |
| `POST` | `/api/tasks/:id/snooze` | Reporter une tâche (`{ "until": "2027-04-01" }`, `null` pour annuler) |
| `GET` / `POST` | `/api/equipment/:id/interventions` | Historique de l'équipement, ajout d'une intervention |
| `GET` / `PUT` / `DELETE` | `/api/interventions/:id` | Détail, modification, suppression |
| `GET` | `/api/equipment/:id/parts` | Pièces déjà utilisées sur l'équipement (suggestions de saisie) |
| `POST` | `/api/interventions/:id/attachments` | Envoyer une pièce jointe |
| `GET` / `DELETE` | `/api/attachments/:id` | Lire ou supprimer une pièce jointe |
| `GET` | `/api/templates` | Lister les modèles |
| `POST`, `PUT` / `DELETE` | `/api/templates`, `/api/templates/:id` | Créer, modifier ou supprimer un modèle (administrateur, après la V1) |
| `GET` | `/api/home-assistant/status` | Intégration active ou non, téléphones et agendas disponibles |
| `PUT` | `/api/me/notify-service` | Choisir son téléphone pour les rappels |
| `POST` | `/api/me/notify-test` | Envoyer une notification de test sur son téléphone |
| `GET` / `PUT` | `/api/settings` | Heure de la tâche quotidienne, puis agenda cible après la V1 (administrateur) |

Toutes les routes exigent un utilisateur identifié par l'ingress, sauf `/api/health`. Les corps de requête sont validés par des schémas Zod. Les messages d'erreur de l'API sont en anglais ; l'interface affiche ses propres messages en français.

## Organisation du code

```
server/
  index.ts                démarrage : configuration, base, migrations, serveur, tâche quotidienne
  app.ts                  application Hono : middlewares, montage des routes, fichiers statiques
  config.ts               variables d'environnement et options de l'add-on
  database.ts             connexion better-sqlite3 + Kysely, transactions
  db-schema.ts            types des tables pour Kysely
  migrations/             migrations numérotées
  auth.ts                 identité par l'ingress, contrôle de l'origine, administrateurs
  users.ts
  equipment.ts            équipements et relevés en base
  equipment-routes.ts
  tasks.ts                tâches d'entretien et modèles en base
  task-routes.ts
  builtin-templates.ts    contenu des modèles fournis
  schedule.ts             calcul des échéances et des états (logique pure)
  component-mileage.ts    km parcourus par une pièce montée (logique pure)
  components.ts           pièces du véhicule et leurs poses en base
  component-routes.ts
  interventions.ts        interventions, tâches couvertes, pièces
  intervention-routes.ts
  attachments.ts          stockage et vérification des fichiers
  home-assistant.ts       client de l'API de Home Assistant
  daily-run.ts            tâche quotidienne : notifications et agenda
  settings.ts
client/
  index.html, main.tsx, app.tsx, api.ts (client Hono typé), format.ts, style.css
  views/                  tableau de bord, équipements, fiche équipement,
                          intervention, modèles, réglages
  components/             composants réutilisables
  image-resize.ts         réduction des photos avant l'envoi
shared/
  equipment.ts            types et familles d'équipement
  schemas.ts              schémas Zod partagés (corps de requête, réponses)
  schedule-rules.ts       règles communes (validation des périodicités, formats)
public/                   interface compilée par Vite (non versionné)
tests/                    *.test.ts, *.test.tsx
home-assistant/my-upkeep/ config.yaml, DOCS.md, CHANGELOG.md, icon.png
repository.yaml, Dockerfile, vite.config.ts, .github/workflows/ (ci.yml, release.yml)
```

En développement, `npm run dev` lance le serveur Hono (port 3001, `node --watch`) et le serveur de Vite (port 5173) qui recharge l'interface à chaud et relaie `api/` vers Hono. Vite compile avec `base: './'` pour que les chemins restent relatifs derrière l'ingress.

## Hébergement

Comme garde-manger pour la publication : add-on Home Assistant distribué par ce dépôt (public), image `node:24-alpine` publiée sur `ghcr.io/tmarignier/{arch}-my-upkeep` pour `amd64` et `aarch64`, données dans `/data` (base et pièces jointes), sauvegarde à froid (`backup: cold`). Différence : accès **uniquement par l'ingress**, dans le menu latéral et l'application Home Assistant, sans port direct sur le réseau local ; depuis l'extérieur, par l'accès habituel à Home Assistant (Tailscale).

Points propres à my-upkeep dans `config.yaml` :

```yaml
slug: my_upkeep
watchdog: http://[HOST]:[PORT:3001]/api/health
ingress: true
ingress_port: 3001
panel_icon: mdi:wrench-clock
panel_title: Entretien
homeassistant_api: true
backup: cold
options:
  admins: []
schema:
  admins:
    - str
```

L'image installe ses dépendances de production avec `npm ci --omit=dev --ignore-scripts` : better-sqlite3 fournit des binaires précompilés pour Alpine (musl) en `amd64` et `aarch64`, rien n'est compilé. L'intégration continue construit l'image et vérifie qu'elle démarre. Les étapes de publication sont dans [Publier une version](publication.md), l'installation dans le [guide d'installation](installation.md).

Les pièces jointes étant dans `/data`, elles sont incluses dans les sauvegardes de Home Assistant. La réduction des photos limite leur poids ; la taille du dossier est affichée dans les réglages pour la surveiller.
