# Conventions du projet my-upkeep

Application web familiale de suivi de l'entretien des véhicules et des équipements de la maison, installée en add-on Home Assistant. Avant de coder, lire [docs/architecture.md](docs/architecture.md) et l'étape en cours du [plan](docs/plan.md).

Le projet reprend le socle et les conventions de [garde-manger](https://github.com/tmarignier/garde-manger) (même auteur). En cas de doute sur une question technique que ce document ne tranche pas (serveur HTTP, sessions, ingress, add-on, publication), faire comme garde-manger.

## Environnement

- **Node.js 24** (LTS). La version est fixée dans `.nvmrc` et dans `engines` du `package.json`.
- **TypeScript** partout, en mode `strict`. Node.js exécute directement les fichiers `.ts` du serveur et des tests ; seul le code de `client/` est compilé, vers `public/js/`.
- Dépendances : uniquement `typescript` et `@types/node` en développement. Toute nouvelle dépendance suit la [politique de dépendances](docs/architecture.md#politique-de-dépendances) et est ajoutée au tableau de ce document, dans la même pull request.

## Commandes

| Commande | Rôle |
|---|---|
| `npm install` | Installer les dépendances de développement |
| `npm run dev` | Compiler l'interface en continu et lancer le serveur avec rechargement automatique (`node --watch`) |
| `npm run build` | Compiler l'interface vers `public/js/` |
| `npm start` | Compiler l'interface puis lancer le serveur |
| `npm test` | Lancer les tests (`node --test`) |
| `npm run typecheck` | Vérifier les types du serveur et de l'interface (`tsc --noEmit`) |
| `npm run addon:local` | Préparer l'add-on Home Assistant local dans `dist/my-upkeep/` (à partir de l'étape 5) |

Avant chaque commit : `npm run typecheck` et `npm test` doivent passer. L'intégration continue les relance sur chaque pull request et sur `main`.

## Configuration

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3001` | Port d'écoute (3000 est pris par garde-manger) |
| `DATABASE_PATH` | `./data/my-upkeep.db` | Base SQLite (`/data/my-upkeep.db` dans l'add-on) |
| `ATTACHMENTS_DIR` | `./data/attachments` | Pièces jointes (`/data/attachments` dans l'add-on) |
| `SUPERVISOR_TOKEN` | fourni par Home Assistant | Jeton d'accès à l'API de Home Assistant dans l'add-on |
| `HA_API_URL`, `HA_TOKEN` | absents | En développement, pour tester contre un vrai Home Assistant (jeton longue durée) |

- Sans `SUPERVISOR_TOKEN` ni `HA_TOKEN`, l'intégration à Home Assistant est désactivée, sans erreur.
- Les dossiers `data/`, `public/js/` et `dist/` ne sont pas versionnés.
- L'interface utilise des chemins relatifs (`api/...`, jamais `/api/...`) pour fonctionner derrière l'ingress de Home Assistant.

## Versions

Comme garde-manger : une nouvelle version change, dans la même pull request, `package.json` (et `package-lock.json`), `home-assistant/my-upkeep/config.yaml` et ajoute son entrée en tête de `home-assistant/my-upkeep/CHANGELOG.md`. Après la fusion, le workflow « Release » lancé à la main sur `main` publie l'image et crée l'étiquette `vX.Y.Z`.

## TypeScript

- Options clés de `tsconfig.json` : `strict`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `module: nodenext`.
- Pas d'`enum`, de `namespace` ni de propriétés de paramètres de constructeur : utiliser des unions de chaînes et des objets `as const`.
- Imports relatifs avec l'extension `.ts`. Imports de types avec `import type`.
- Pas de `any`. Les données venant de l'extérieur (corps de requête, lignes SQLite, réponses de Home Assistant) sont typées `unknown` puis validées.
- Les types partagés entre serveur et interface vivent dans `shared/`.
- Modules ES uniquement (`"type": "module"`).

## Langue

- **Le code est en anglais** : noms de variables, fonctions, types, fichiers, routes de l'API, tables et colonnes, commentaires, messages d'erreur internes et logs.
- **L'interface est en français** : tous les textes affichés à la famille, y compris les notifications et les événements d'agenda.
- **La documentation (`docs/`, ce fichier) est en français.**

Vocabulaire du domaine, à utiliser partout pour rester cohérent :

| Français | Anglais |
|---|---|
| équipement (véhicule, appareil) | `equipment` (invariable : `equipmentList`, `equipmentId`) |
| type d'équipement | `kind` |
| famille | `family` |
| relevé de kilométrage | `reading` (`mileageReading`) |
| kilométrage | `mileage` |
| compteur kilométrique | `odometer` |
| plan d'entretien | `maintenance plan` |
| tâche d'entretien | `task` (`maintenanceTask`) |
| modèle de plan | `template` |
| périodicité | `interval` (`intervalMonths`, `intervalKm`) |
| échéance | `due` (`dueOn`, `dueMileage`, `estimatedDueOn`) |
| point de départ | `baseline` |
| état : en retard, bientôt, à jour | `status` : `'overdue'`, `'soon'`, `'ok'` |
| reporter | `snooze` |
| intervention | `intervention` |
| pièce, consommable | `part` |
| prestataire | `provider` |
| coût | `cost` (`costCents`) |
| pièce jointe | `attachment` |
| tâche quotidienne | `dailyRun` |
| utilisateur, compte | `user` |
| administrateur | `admin` |

## Style de code

- Indentation de 2 espaces, guillemets simples, points-virgules.
- `camelCase` pour les variables et fonctions (`computeTaskStatus`), `PascalCase` pour les types (`MaintenanceTask`), `kebab-case` pour les fichiers (`daily-run.ts`). Tables et colonnes SQLite en `snake_case` (`interval_km`).
- Fonctions courtes et pures dès que possible. La logique métier (calcul des échéances, rythme kilométrique, ajout de mois) ne dépend ni de HTTP, ni de SQLite, ni de l'horloge : la date du jour est toujours passée en paramètre.
- Montants en centimes et kilométrages en entiers ; jamais de nombres à virgule pour l'argent.
- Commentaires en anglais, seulement quand le code ne suffit pas à expliquer le pourquoi.
- Requêtes SQL toujours paramétrées, jamais construites par concaténation.

## Tests

- Fichiers `tests/*.test.ts`, avec `node:test` et `node:assert/strict`.
- Logique métier : tests unitaires, en particulier `schedule.ts` (chaque règle du [calcul des échéances](docs/architecture.md#calcul-des-échéances) a son test).
- API : tests qui démarrent le serveur sur un port libre avec une base SQLite en mémoire (`:memory:`) et un dossier temporaire pour les pièces jointes.
- Home Assistant : jamais appelé pour de vrai dans les tests ; un faux serveur HTTP enregistre les appels reçus.
- Chaque correction de bug commence par un test qui le reproduit.

## Git

- Une branche et une pull request par étape du plan ou par fonctionnalité.
- Messages de commit en anglais, à l'impératif (« Add due date computation »).
- La documentation est mise à jour dans la même pull request que le code qu'elle décrit.
