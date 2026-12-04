# my-upkeep

L'entretien des véhicules et des équipements de la maison, partagé par toute la famille : ce qui a été fait, ce qu'il faudra faire, et quand.

## Premier lancement

1. Dans l'onglet « Configuration », ajoutez dans **Administrateurs** l'identifiant de connexion Home Assistant de chaque administrateur (celui qu'on tape pour se connecter, par exemple `lea`, pas le nom affiché), puis enregistrez.
2. Démarrez l'add-on, puis cliquez sur « Ouvrir l'interface web » (ou sur « Entretien » dans le menu latéral).

Il n'y a pas de compte à créer : chaque membre de la famille utilise son compte Home Assistant. Il est reconnu à sa première visite.

## Ouvrir l'application

- **Sur ordinateur** : menu latéral de Home Assistant, « Entretien ».
- **Sur téléphone** : dans l'application Home Assistant, même menu. Fonctionne hors de la maison si Home Assistant y est accessible.

L'application s'ouvre uniquement par Home Assistant : elle n'a pas d'adresse directe sur le réseau local.

## Sauvegardes

Les données (`/data/my-upkeep.db` et les pièces jointes dans `/data/attachments`) font partie des sauvegardes de Home Assistant. Pendant une sauvegarde, l'add-on est arrêté quelques secondes, le temps de copier une base fermée proprement, puis il redémarre tout seul.

Pour restaurer, restaurez l'add-on « my-upkeep » depuis une sauvegarde (Paramètres > Système > Sauvegardes).

## Désinstallation

Désinstaller l'add-on efface ses données : faites une sauvegarde avant.

Le guide complet est sur [GitHub](https://github.com/tmarignier/my-upkeep/blob/main/docs/installation.md).

## Mises à jour

Une nouvelle version apparaît dans Paramètres > Modules complémentaires. Les données sont conservées ; la base est mise à jour automatiquement au démarrage. Le détail des versions est dans l'onglet « Journal des modifications ».
