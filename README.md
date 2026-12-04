# my-upkeep

Application web pour suivre l'entretien des véhicules et des équipements de la maison : ce qui a été fait, ce qu'il faudra faire, et quand. Utilisable depuis Home Assistant, sur iPhone et sur ordinateur, par toute la famille.

## État du projet

La première version (1.0.0) est construite, en suivant le [plan de développement](docs/plan.md) : équipements et relevés, plans d'entretien et échéances, interventions et historique, rappels sur le téléphone par Home Assistant, et pièces jointes.

## Démarrer

Il faut Node.js 24 (voir `.nvmrc`).

```sh
npm install
npm run dev
```

L'application est alors disponible sur <http://localhost:5173>, avec un utilisateur simulé (`DEV_USER`, administrateur). Les données sont enregistrées dans `data/my-upkeep.db` et les pièces jointes dans `data/attachments/`.

Dans Home Assistant, il n'y a pas de comptes à créer : chaque membre de la famille utilise son compte Home Assistant, et les administrateurs sont désignés dans les options de l'add-on.

## Tester en local (Ubuntu)

Pour essayer l'application sur son ordinateur, sans Home Assistant.

1. Installer Node.js 24, par exemple avec [nvm](https://github.com/nvm-sh/nvm) : `nvm install` dans le dossier du projet lit la version dans `.nvmrc`.
2. Récupérer le projet et installer les dépendances :

   ```sh
   git clone https://github.com/tmarignier/my-upkeep.git
   cd my-upkeep
   npm install
   ```

3. Lancer l'application, au choix :
   - `npm run dev` : interface sur <http://localhost:5173>, rechargée à chaque modification du code. L'utilisateur simulé s'appelle `dev` et il est administrateur.
   - `DEV_USER=thibault ADMINS=thibault npm start` : version compilée, comme dans l'add-on, sur <http://localhost:3001>. Sans `DEV_USER`, le serveur refuse les requêtes, puisqu'il attend l'identité envoyée par Home Assistant.

   Pour essayer avec un autre membre de la famille, relancer avec un autre `DEV_USER` (par exemple `DEV_USER=lea`) ; seuls les noms listés dans `ADMINS` (séparés par des virgules) sont administrateurs.

4. Les données sont dans `data/my-upkeep.db` et les pièces jointes dans `data/attachments/`. Supprimer le dossier `data/` pour repartir de zéro.

Pour tester les notifications sur le téléphone, créer un jeton d'accès longue durée dans Home Assistant (Profil > Sécurité) et lancer l'application avec `HA_API_URL=http://homeassistant.local:8123/api HA_TOKEN=<jeton>`. Sans ces variables, les notifications sont simplement désactivées.

Depuis un téléphone sur le même réseau, `npm start` est joignable à l'adresse `http://<adresse-de-l-ordinateur>:3001`.

## Installer

L'application s'installe comme add-on Home Assistant, en ajoutant ce dépôt dans la boutique des modules complémentaires (Paramètres > Modules complémentaires > Boutique > ⋮ > Dépôts), comme [garde-manger](https://github.com/tmarignier/garde-manger). Le détail est dans le [guide d'installation](docs/installation.md).

## Documentation

- [Vision](docs/vision.md) : pourquoi ce projet, pour qui, et ce qu'il n'est pas.
- [Fonctionnalités](docs/fonctionnalites.md) : le périmètre de la première version et la suite.
- [Architecture](docs/architecture.md) : les choix techniques, le modèle de données et l'intégration à Home Assistant.
- [Plan de développement](docs/plan.md) : les étapes pour construire la première version.
- [Installation](docs/installation.md) et [publication d'une version](docs/publication.md).

Les conventions de développement sont dans [CLAUDE.md](CLAUDE.md).

## Licence

my-upkeep est distribué sous [licence MIT](LICENSE).
