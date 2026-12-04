# Architecture technique

## Objectifs

- **Même socle que garde-manger** : mêmes choix techniques, mêmes conventions, même façon d'installer et de publier. Ce qui a été appris sur garde-manger sert ici tel quel.
- **TypeScript partout** : serveur, interface et tests.
- **Code en anglais** : noms, fichiers, routes, tables et commentaires. L'interface reste en français pour la famille.
- **Dépendances minimales** : on part de ce que fournissent le navigateur et Node.js, et chaque bibliothèque ajoutée doit être justifiée.
- **Partagée** : tous les membres de la famille voient et modifient les mêmes équipements.
- **Appuyée sur Home Assistant** pour ce qu'il sait déjà faire : notifications sur les téléphones et agendas.

## Vue d'ensemble

```
 iPhone (Safari ou        ┐            Serveur Home Assistant OS (maison)
 application HA)          │   ┌───────────────────────────────────────────────┐
                          ├──►│ Add-on my-upkeep                              │
 Ordinateur (navigateur)  ┘   │   Serveur Node.js ──► SQLite (my-upkeep.db)   │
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

Identiques à garde-manger (voir son `docs/architecture.md` pour le détail des raisons) :

| Sujet | Choix |
|---|---|
| Langage | TypeScript, en mode strict, exécuté directement par Node.js (suppression des types) |
| Interface | HTML, CSS et TypeScript sans framework, compilé par `tsc` vers `public/js/` |
| Mise en page | CSS responsive, pensée d'abord pour le mobile |
| Installation sur iPhone | Manifeste web et icônes (ajout à l'écran d'accueil) |
| Serveur | Node.js 24 (LTS), module intégré `node:http` |
| Base de données | SQLite via `node:sqlite`, en mode WAL, tables `STRICT` |
| Tests | `node:test`, tests en TypeScript |
| Vérification des types | `tsc --noEmit` |
| Installation | Add-on Home Assistant, distribué par ce dépôt |

Différences avec garde-manger :

- **Port 3001** au lieu de 3000, pour que les deux add-ons cohabitent sur le même serveur.
- **Fichiers envoyés** (pièces jointes), stockés à côté de la base.
- **Appels à Home Assistant** (notifications, agendas) et **tâche quotidienne**.

### Code repris de garde-manger

Le serveur HTTP, le routeur, la base et ses migrations, les comptes, les sessions et les écrans de connexion sont **copiés** depuis garde-manger au démarrage du projet, puis vivent leur vie. Pas de bibliothèque commune pour l'instant : deux applications ne justifient pas un paquet partagé à publier et versionner. À reconsidérer si une troisième application arrive.

## Politique de dépendances

Celle de garde-manger : aucune dépendance d'exécution au départ. Une bibliothèque peut être ajoutée si elle évite d'écrire et de maintenir une quantité significative de code, si elle est stable et largement utilisée, et si elle apporte peu de dépendances indirectes. Chaque ajout est noté ici avec sa raison.

Dépendances actuelles :

| Bibliothèque | Type | Raison |
|---|---|---|
| `typescript` | développement | Vérification des types et compilation de l'interface. |
| `@types/node` | développement | Types des modules intégrés de Node.js. |

Pas de bibliothèque pour les appels à Home Assistant (`fetch` intégré), ni pour les envois de fichiers (corps de requête brut, voir [Pièces jointes](#pièces-jointes)), ni pour les dates (fonctions maison testées, voir [Calcul des échéances](#calcul-des-échéances)).

## Utilisateurs et sécurité

Repris de garde-manger, à l'identique : comptes locaux (nom et mot de passe), premier compte administrateur, mots de passe hachés avec `scrypt`, sessions de 90 jours en base (empreinte SHA-256 du jeton), cookie `HttpOnly` et `SameSite=Strict` limité au préfixe de l'ingress, requêtes d'écriture en JSON obligatoire (415 sinon), pas d'inscription libre ni de récupération par e-mail.

Ajouts :

- Le **jeton du Supervisor** (`SUPERVISOR_TOKEN`) ne quitte jamais le serveur : l'interface ne parle qu'à l'API de my-upkeep, qui appelle Home Assistant.
- Les **réglages Home Assistant** (agenda cible, heure de la tâche quotidienne) sont réservés à l'administrateur. Chaque membre choisit seulement son propre téléphone pour les notifications.
- Les **envois de fichiers** font exception à la règle du JSON : ils exigent l'en-tête `X-My-Upkeep-Upload: 1`, qu'un autre site ne peut pas ajouter sans autorisation préalable du navigateur (CORS).

## Modèle de données

Les noms des tables et colonnes sont en anglais, en `snake_case`. Dates de jour au format `YYYY-MM-DD`, instants en ISO 8601 UTC, booléens en `0`/`1`, montants en **centimes** (entiers), kilométrages en **km entiers**.

```
users                     comptes de la famille (repris de garde-manger)
  id, name, name_key (unique), password_hash, is_admin, created_at,
  notify_service (service de notification Home Assistant choisi, ex. 'mobile_app_iphone_de_lea', optionnel)

sessions                  sessions de connexion (repris de garde-manger)
  id, user_id, expires_at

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

interventions             interventions réalisées
  id, equipment_id, done_on, mileage (optionnel), description,
  cost_cents (optionnel), provider (optionnel), user_id, created_at, updated_at

intervention_tasks        tâches couvertes par une intervention
  intervention_id, task_id (clé primaire composée)

intervention_parts        pièces et consommables d'une intervention
  id, intervention_id, position, name, reference, quantity (texte libre : « 4,5 L », « 2 »)

attachments               pièces jointes d'une intervention
  id, intervention_id, file_name, content_type, size_bytes,
  storage_key (nom du fichier sur disque, aléatoire), user_id, created_at

task_notifications        notifications déjà envoyées
  task_id, status ('soon' ou 'overdue'), due_key, user_id, sent_at
  (clé primaire : task_id, status, due_key, user_id)

calendar_events           échéances déjà inscrites dans l'agenda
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

Comme garde-manger : scripts SQL numérotés appliqués au démarrage par `server/database.ts`, version dans `PRAGMA user_version`, une transaction par migration, une migration publiée n'est jamais modifiée.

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

## Intégration à Home Assistant

### Accès à l'API

L'add-on déclare `homeassistant_api: true` dans `config.yaml`. Home Assistant lui fournit alors la variable `SUPERVISOR_TOKEN`, et l'API REST de Home Assistant est joignable à `http://supervisor/core/api`. Tous les appels passent par `server/home-assistant.ts`, un petit client `fetch` avec délai d'attente et journalisation des erreurs.

En développement, hors de Home Assistant, les variables `HA_API_URL` et `HA_TOKEN` (jeton d'accès longue durée créé dans le profil Home Assistant) permettent de tester contre le vrai serveur. Sans elles, l'intégration est désactivée et l'interface l'indique. Les tests utilisent un faux serveur Home Assistant démarré sur un port libre.

Une panne de Home Assistant ne bloque jamais l'application : les échéances restent affichées, et les envois manqués sont retentés à la tâche quotidienne suivante.

### Notifications

- La liste des téléphones vient de `GET /api/services` : les services du domaine `notify` dont le nom commence par `mobile_app_`.
- L'envoi passe par `POST /api/services/notify/<service>` avec un titre (« Clio : vidange »), un message (« À faire avant le 12 mars ou 75 000 km ») et un lien vers le panneau de l'add-on (`data.url`) pour ouvrir l'application d'un toucher. Le chemin du panneau dépend de l'identifiant de l'add-on attribué par Home Assistant : il est lu au démarrage (`/addons/self/info` du Supervisor). À vérifier pendant l'étape des notifications.
- Une notification est envoyée à chaque membre qui a choisi un téléphone, pour chaque tâche passée à `soon` ou `overdue` depuis la dernière tâche quotidienne, puis notée dans `task_notifications` pour ne pas la répéter.

### Agenda

- La liste des agendas vient de `GET /api/states` : les entités `calendar.*`. L'administrateur choisit celle à utiliser, ou aucune.
- Quand une tâche passe à `soon`, un événement journée entière est créé par `POST /api/services/calendar/create_event` (`summary`, `description`, `start_date`, `end_date` = lendemain), puis noté dans `calendar_events`.
- **Contrainte** : Home Assistant permet de créer un événement par ce service, mais pas de le modifier ni de le supprimer. Si une échéance déjà inscrite change de date (relevé de kilométrage, intervention saisie plus tard), l'ancien événement reste dans l'agenda. C'est pourquoi l'événement n'est créé qu'à l'état `soon`, quand la date est assez sûre. À réévaluer selon l'usage : un agenda local pourrait être mis à jour par l'API WebSocket de Home Assistant, et un flux `.ics` lu par l'intégration Remote Calendar éviterait le problème pour l'agenda de Home Assistant (mais pas pour Google Agenda).

### Tâche quotidienne

Un minuteur interne vérifie toutes les 15 minutes si la tâche du jour a été faite (`last_daily_run_on`) et si l'heure réglée (`daily_run_hour`, 9 h par défaut) est passée. Si non, il calcule les états de toutes les tâches, envoie les notifications et crée les événements d'agenda. Ce fonctionnement rattrape naturellement une journée manquée (add-on arrêté, serveur redémarré). L'heure locale est celle de Home Assistant (variable `TZ` du conteneur, à vérifier pendant l'étape des notifications).

## Pièces jointes

- Envoi par `POST /api/interventions/:id/attachments`, un fichier par requête, corps brut (pas de `multipart`), avec `Content-Type` du fichier, nom dans l'en-tête `X-File-Name` (encodé en URI) et l'en-tête `X-My-Upkeep-Upload: 1`.
- Types acceptés : JPEG, PNG, WebP et PDF, vérifiés sur les premiers octets du fichier et pas seulement sur l'en-tête. 10 Mo au plus.
- Les photos sont réduites dans le navigateur avant l'envoi (2 000 pixels au plus sur le grand côté, JPEG qualité 0,8, via `canvas`) : quelques centaines de Ko par photo.
- Les fichiers sont écrits dans `ATTACHMENTS_DIR` (`/data/attachments` dans l'add-on) sous un nom aléatoire (`storage_key`), jamais sous le nom envoyé.
- Lecture par `GET /api/attachments/:id`, avec le type enregistré, `Content-Disposition` et `X-Content-Type-Options: nosniff`.
- Supprimer une intervention supprime ses pièces jointes, en base et sur disque.

## API

Routes reprises de garde-manger : `GET /api/health`, `GET /api/session`, `POST /api/setup`, `POST /api/login`, `POST /api/logout`, `PUT /api/me/password`, `GET|POST /api/users`, `PUT|DELETE /api/users/:id`.

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/dashboard` | Tâches en retard et bientôt dues, tous équipements confondus, triées par urgence |
| `GET` / `POST` | `/api/equipment` | Lister (`?archived=1` pour les archivés) ou ajouter des équipements ; l'ajout peut appliquer un modèle (`templateId`) |
| `GET` / `PUT` / `DELETE` | `/api/equipment/:id` | Fiche (avec tâches et états), modification, suppression |
| `POST` | `/api/equipment/:id/archive` | Archiver ou désarchiver (`{ "archived": true }`) |
| `GET` / `POST` | `/api/equipment/:id/readings` | Relevés de kilométrage, ajout d'un relevé |
| `DELETE` | `/api/readings/:id` | Supprimer un relevé saisi à la main |
| `POST` | `/api/equipment/:id/tasks` | Ajouter une tâche d'entretien |
| `PUT` / `DELETE` | `/api/tasks/:id` | Modifier ou supprimer une tâche |
| `POST` | `/api/tasks/:id/snooze` | Reporter une tâche (`{ "until": "2027-04-01" }`, `null` pour annuler) |
| `GET` / `POST` | `/api/equipment/:id/interventions` | Historique de l'équipement, ajout d'une intervention |
| `GET` / `PUT` / `DELETE` | `/api/interventions/:id` | Détail, modification, suppression |
| `GET` | `/api/equipment/:id/parts` | Pièces déjà utilisées sur l'équipement (suggestions de saisie) |
| `POST` | `/api/interventions/:id/attachments` | Envoyer une pièce jointe |
| `GET` / `DELETE` | `/api/attachments/:id` | Lire ou supprimer une pièce jointe |
| `GET` / `POST` | `/api/templates` | Lister les modèles, en créer un (administrateur) |
| `PUT` / `DELETE` | `/api/templates/:id` | Modifier ou supprimer un modèle (administrateur) |
| `GET` | `/api/home-assistant/status` | Intégration active ou non, téléphones et agendas disponibles |
| `PUT` | `/api/me/notify-service` | Choisir son téléphone pour les rappels |
| `POST` | `/api/me/notify-test` | Envoyer une notification de test sur son téléphone |
| `GET` / `PUT` | `/api/settings` | Agenda cible et heure de la tâche quotidienne (administrateur) |

Toutes les routes exigent une session valide, sauf celles marquées « sans connexion » dans garde-manger. Les messages d'erreur de l'API sont en anglais ; l'interface affiche ses propres messages en français.

## Organisation du code

```
server/
  index.ts, server.ts, router.ts, routes.ts, http.ts, static.ts   repris de garde-manger
  database.ts             SQLite, tables, migrations, transactions
  auth.ts, users.ts, account-routes.ts                            repris de garde-manger
  equipment.ts            équipements et relevés en base
  equipment-routes.ts
  tasks.ts                tâches d'entretien et modèles en base
  task-routes.ts
  builtin-templates.ts    contenu des modèles fournis
  schedule.ts             calcul des échéances et des états (logique pure)
  interventions.ts        interventions, tâches couvertes, pièces
  intervention-routes.ts
  attachments.ts          stockage et vérification des fichiers
  home-assistant.ts       client de l'API de Home Assistant
  daily-run.ts            tâche quotidienne : notifications et agenda
  settings.ts
client/
  app.ts, api.ts, dom.ts, format.ts
  views/                  installation, connexion, comptes, tableau de bord,
                          équipements, fiche équipement, intervention, modèles, réglages
  image-resize.ts         réduction des photos avant l'envoi
shared/
  types.ts                types partagés
  equipment.ts            types et familles d'équipement
  schedule-rules.ts       règles communes (validation des périodicités, formats)
public/                   index.html, style.css, manifest.webmanifest, icônes
tests/                    *.test.ts
home-assistant/my-upkeep/ config.yaml, DOCS.md, CHANGELOG.md, icon.png
repository.yaml, Dockerfile, .github/workflows/ (ci.yml, release.yml)
```

## Hébergement

Comme garde-manger : add-on Home Assistant distribué par ce dépôt (public), image publiée sur `ghcr.io/tmarignier/{arch}-my-upkeep` pour `amd64` et `aarch64`, données dans `/data` (base et pièces jointes), sauvegarde à froid (`backup: cold`), ingress dans le menu latéral et port direct sur le réseau local, accès depuis l'extérieur par Tailscale.

Points propres à my-upkeep dans `config.yaml` :

```yaml
slug: my_upkeep
ingress_port: 3001
ports:
  3001/tcp: 3001
panel_icon: mdi:wrench-clock
homeassistant_api: true
backup: cold
```

Les pièces jointes étant dans `/data`, elles sont incluses dans les sauvegardes de Home Assistant. La réduction des photos limite leur poids ; la taille du dossier est affichée dans les réglages pour la surveiller.
