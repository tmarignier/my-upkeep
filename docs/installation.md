# Installation

my-upkeep s'installe comme **add-on Home Assistant** : il tourne sur le serveur Home Assistant du foyer, démarre avec lui, et ses données font partie des sauvegardes de Home Assistant. Il s'ouvre uniquement par Home Assistant, avec les comptes Home Assistant de la famille.

## 1. Ce qu'il faut

- **Home Assistant OS** (ou Home Assistant Supervised) : ce sont les seules installations de Home Assistant qui gèrent les add-ons. Le type d'installation est indiqué dans Paramètres > À propos.
- Un serveur **`amd64`** (PC, mini-PC, NUC) ou **`aarch64`** (Raspberry Pi 4 ou 5, Home Assistant Green ou Yellow) : Paramètres > Système > Matériel.
- Un **compte administrateur** de Home Assistant, pour installer l'add-on.
- Un **compte Home Assistant pour chaque membre de la famille** qui utilisera l'application (Paramètres > Personnes). Un compte « utilisateur » simple suffit.

## 2. Installer l'add-on

Depuis un navigateur connecté à Home Assistant, ce bouton ouvre directement l'ajout du dépôt.

[![Ajouter le dépôt à Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Ftmarignier%2Fmy-upkeep)

Ou à la main :

1. Dans Home Assistant : Paramètres > Modules complémentaires > Boutique des modules complémentaires.
2. Menu ⋮ en haut à droite > Dépôts, ajouter `https://github.com/tmarignier/my-upkeep`, puis fermer.
3. Recharger la page : l'add-on **my-upkeep** apparaît dans la boutique.

Ensuite :

1. Cliquer sur l'add-on **my-upkeep**, puis **Installer**. Home Assistant télécharge une image toute prête.
2. Onglet **Configuration** : dans **Administrateurs**, ajouter l'identifiant de connexion Home Assistant de chaque administrateur (celui qu'on tape pour se connecter, par exemple `lea`, visible dans Paramètres > Personnes > Utilisateurs), puis **Enregistrer**.
3. Onglet **Info**, activer :
   - **Démarrer au démarrage**, pour qu'il tourne en permanence ;
   - **Chien de garde**, pour qu'il redémarre s'il s'arrête ;
   - **Afficher dans la barre latérale**.
4. Cliquer sur **Démarrer**. L'onglet Journal doit afficher `my-upkeep 0.1.0 listening on port 3001`.

## 3. Ouvrir l'application

- **Sur ordinateur** : menu latéral de Home Assistant, « Entretien ».
- **Sur iPhone ou Android** : dans l'application Home Assistant (Companion App), même menu.

Il n'y a pas de compte à créer : l'application reconnaît le membre connecté à Home Assistant et l'accueille par son nom. Les administrateurs voient « Vous êtes administrateur ».

L'application n'a pas d'adresse directe sur le réseau local (pas de port ouvert) : c'est ce qui garantit que l'identité transmise par Home Assistant ne peut pas être imitée. Elle ne s'installe donc pas sur l'écran d'accueil comme une application à part ; on l'ouvre depuis Home Assistant. Depuis l'extérieur, elle est accessible comme Home Assistant lui-même (Tailscale, Home Assistant Cloud…).

## 4. Sauvegardes

L'add-on est inclus dans les sauvegardes de Home Assistant (Paramètres > Système > Sauvegardes), avec la base et les pièces jointes. Pendant la sauvegarde, il est arrêté quelques secondes pour copier une base fermée proprement, puis redémarre tout seul.

Conseils :

- programmer une **sauvegarde automatique** quotidienne, la nuit ;
- envoyer les sauvegardes **hors du serveur** (NAS, stockage en ligne, Home Assistant Cloud), pour survivre à une panne du disque.

Pour restaurer : Paramètres > Système > Sauvegardes, choisir la sauvegarde, puis restaurer l'add-on « my-upkeep ».

## 5. Mises à jour

Quand une nouvelle version est publiée, Home Assistant la propose dans Paramètres > Modules complémentaires. **Mettre à jour** télécharge la nouvelle version et redémarre l'add-on ; les données sont conservées et la base est mise à jour automatiquement au démarrage. Cocher « Créer une sauvegarde » avant la mise à jour permet de revenir en arrière. Les nouveautés de chaque version sont dans l'onglet « Journal des modifications » de l'add-on.

## En cas de problème

- **L'add-on n'apparaît pas dans la boutique** : vérifier l'adresse du dépôt, puis menu ⋮ > **Rechercher des mises à jour** et recharger la page. S'il n'apparaît toujours pas, l'architecture du serveur n'est sans doute pas prise en charge (voir [Ce qu'il faut](#1-ce-quil-faut)).
- **« Impossible d'identifier l'utilisateur »** : l'application a été ouverte autrement que par Home Assistant. L'ouvrir depuis le menu latéral.
- **Un administrateur n'est pas reconnu** : vérifier dans l'onglet Configuration que c'est bien l'identifiant de connexion (et pas le nom affiché) qui est saisi, en respectant les majuscules, puis redémarrer l'add-on.
- **Autre souci** : l'onglet Journal de l'add-on affiche les erreurs. Les problèmes se signalent sur [GitHub](https://github.com/tmarignier/my-upkeep/issues), avec le journal et la version de l'add-on.

Désinstaller l'add-on **efface ses données** : faire une sauvegarde avant.

La publication des versions et l'installation d'une version de développement sont décrites dans [Publier une version](publication.md).
