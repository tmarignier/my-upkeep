# my-upkeep

Application web pour suivre l'entretien des véhicules et des équipements de la maison : ce qui a été fait, ce qu'il faudra faire, et quand. Utilisable sur iPhone et sur ordinateur, par toute la famille.

## État du projet

Le projet démarre : la documentation décrit la première version, le code reste à écrire en suivant le [plan de développement](docs/plan.md).

## Démarrer

Il faut Node.js 24 (voir `.nvmrc`).

```sh
npm install
npm run dev
```

L'application est alors disponible sur <http://localhost:3001>. Les données sont enregistrées dans `data/my-upkeep.db` et les pièces jointes dans `data/attachments/`.

Au premier lancement, l'application demande de créer le premier compte, qui devient administrateur. Il crée ensuite les comptes des autres membres de la famille.

## Installer

L'application s'installe comme add-on Home Assistant, en ajoutant ce dépôt dans la boutique des modules complémentaires (Paramètres > Modules complémentaires > Boutique > ⋮ > Dépôts), comme [garde-manger](https://github.com/tmarignier/garde-manger).

## Documentation

- [Vision](docs/vision.md) : pourquoi ce projet, pour qui, et ce qu'il n'est pas.
- [Fonctionnalités](docs/fonctionnalites.md) : le périmètre de la première version et la suite.
- [Architecture](docs/architecture.md) : les choix techniques, le modèle de données et l'intégration à Home Assistant.
- [Plan de développement](docs/plan.md) : les étapes pour construire la première version.

Les conventions de développement sont dans [CLAUDE.md](CLAUDE.md).

## Licence

my-upkeep est distribué sous [licence MIT](LICENSE).
