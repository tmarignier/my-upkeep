# Vision

## Le problème

Les entretiens de la maison sont éparpillés : le carnet de la voiture dans la boîte à gants, la date du dernier ramonage dans un e-mail, la facture de la chaudière dans un tiroir, la révision du vélo dans la tête de quelqu'un. Résultat : on découvre que le contrôle technique est dépassé, on ne sait plus quand la vidange a été faite, ni quelle huile ou quelle taille de pneus il faut racheter.

## La réponse

my-upkeep tient, pour chaque véhicule et chaque équipement de la maison, son **plan d'entretien** et l'**historique de ses interventions**. Il en déduit ce qui arrive à échéance, par date ou par kilométrage, et prévient la famille à temps, sur le téléphone (et plus tard dans l'agenda).

## Pour qui

Pour notre famille uniquement. Tous les membres partagent les mêmes équipements et le même historique, et peuvent les modifier depuis un iPhone ou un ordinateur. L'application n'a pas vocation à être utilisée par d'autres foyers.

## Ce qu'on suit

- **Véhicules motorisés** : voitures, moto, scooter.
- **Vélos et mobilité douce** : vélos, vélos électriques, trottinettes.
- **Maison et électroménager** : chaudière, climatisation, cheminée, lave-linge, détecteurs de fumée…
- **Jardin et outillage** : tondeuse, taille-haie, outils électroportatifs…

## Principes

- **Simple avant tout** : noter une intervention ou un relevé de compteur prend moins d'une minute, depuis le garage ou le parking.
- **Prévenir sans harceler** : un rappel quand une échéance approche, un autre si elle est dépassée, pas plus.
- **Saisie manuelle d'abord** : pas de lecture automatique de compteur ni de facture dans un premier temps.
- **Partir de modèles** : un nouvel équipement reçoit un plan d'entretien type, qu'on ajuste à son carnet constructeur.
- **Intégré à la maison** : l'application tourne sur Home Assistant, comme garde-manger, et s'appuie sur lui pour les notifications et l'agenda.
- **Ne pas réinventer la roue** : TypeScript et SQLite, avec quelques bibliothèques éprouvées pour le serveur, la base et l'interface.

## Ce que l'application n'est pas (pour l'instant)

- Un outil de gestion de flotte ou de suivi de la consommation de carburant.
- Un suivi des heures d'utilisation (tondeuse, groupe électrogène) : les échéances sont par date ou par kilométrage.
- Un outil de prise de rendez-vous avec les garages ou les artisans.
- Un coffre-fort de documents administratifs (carte grise, assurance) : seules les pièces liées aux interventions sont gardées.
