# Publier une version

Ce guide s'adresse au mainteneur du dépôt. Pour installer l'application, voir le [guide d'installation](installation.md). Le fonctionnement technique est décrit dans [Hébergement](architecture.md#hébergement).

## Publier une version

1. Dans une pull request, changer la version (`X.Y.Z`) dans `package.json` et `package-lock.json`, dans `home-assistant/my-upkeep/config.yaml`, et ajouter l'entrée de la version en tête de `home-assistant/my-upkeep/CHANGELOG.md`. Les tests vérifient que les trois correspondent.
2. Après la fusion, lancer la publication : onglet Actions de GitHub, workflow « Release », bouton **Run workflow** sur `main`. Le workflow lit la version dans `package.json`, refuse une version déjà publiée, relance les tests, publie les images `ghcr.io/tmarignier/amd64-my-upkeep:1.2.3` et `ghcr.io/tmarignier/aarch64-my-upkeep:1.2.3`, puis crée l'étiquette `v1.2.3` et la release « my-upkeep 1.2.3 » sur GitHub, avec l'entrée du journal des versions comme notes.

   Si l'étiquette existe déjà sans release, relancer le workflow crée seulement la release, sans republier les images.

   Envoyer soi-même l'étiquette (`git tag v1.2.3 && git push origin v1.2.3`, ou une « release » créée sur GitHub) lance la même publication.

Home Assistant voit la nouvelle version dès la fusion : il vaut mieux lancer la publication juste après, pour que l'image existe quand quelqu'un lance la mise à jour.

Contrairement à garde-manger, l'image installe les dépendances de production (`npm ci --omit=dev`) : l'image `aarch64` est construite sous émulation (QEMU), ce qui rallonge la publication de quelques minutes. Le module natif better-sqlite3 n'est pas compilé : ses binaires précompilés pour Alpine (musl) sont fournis avec le paquet.

Le dépôt et les images doivent rester **publics** pour que Home Assistant les télécharge sans identifiants : sur GitHub, onglet Packages du profil, `amd64-my-upkeep` et `aarch64-my-upkeep` (Package settings > Change visibility). C'est à vérifier quand une nouvelle image est publiée pour la première fois.

## Tester une version de développement

Pour essayer une version non publiée sur un serveur Home Assistant, l'add-on peut être installé en **add-on local**, construit sur le serveur :

1. Sur un ordinateur avec Node.js 24 et le dépôt : `npm install` puis `npm run addon:local`. Le dossier `dist/my-upkeep/` est prêt.
2. Installer l'add-on **Samba share** (ou **Terminal & SSH**) dans Home Assistant, pour accéder aux dossiers du serveur.
3. Copier le dossier `dist/my-upkeep/` dans le dossier `addons` du serveur (`\\homeassistant.local\addons` avec Samba).
4. Boutique des modules complémentaires > menu ⋮ > **Rechercher des mises à jour** : l'add-on apparaît dans la section « Modules complémentaires locaux ». L'installer : Home Assistant construit l'image sur place, ce qui prend quelques minutes.
5. Continuer à partir de l'étape [Installer l'add-on](installation.md#2-installer-ladd-on) du guide d'installation.

Pour mettre à jour un add-on local, recommencer les étapes 1 et 3, puis **Reconstruire** depuis la page de l'add-on.

Pour Home Assistant, l'add-on local et celui du dépôt sont deux add-ons différents : les données de l'un ne passent pas à l'autre, et désinstaller un add-on efface ses données.

## Vérifier l'identité transmise par l'ingress

À la première installation (et après une mise à jour majeure de Home Assistant), vérifier depuis le navigateur et depuis l'application Home Assistant du téléphone :

- l'accueil affiche « Bonjour » suivi du nom affiché de la personne connectée, accents compris ;
- un administrateur listé dans les options voit « Vous êtes administrateur », un autre membre non ;
- le journal de l'add-on ne montre aucune requête refusée (403) en usage normal.
