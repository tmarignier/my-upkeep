# Journal des versions

## 1.1.1

- Correction : après une mise à jour, l'application pouvait s'ouvrir sur un écran vide tant qu'on ne rechargeait pas la page. Le navigateur gardait en cache l'ancienne page d'accueil, qui pointait vers des fichiers disparus.

## 1.1.0

- Pièces du véhicule : pneus hiver et été, chaîne, plaquettes… chacune suivie à part, montée ou stockée.
- Une pièce compte ses propres kilomètres, seulement quand elle est montée ; changer de pneus à la saison se note en un geste.
- Les tâches d'une pièce (remplacement, contrôle) sont calculées sur ses kilomètres et apparaissent au tableau de bord et dans les rappels.

## 1.0.0

Première version complète :

- factures et photos jointes aux interventions, prises directement avec le téléphone ;
- les photos sont réduites avant l'envoi, et la taille totale des pièces jointes est affichée dans les réglages.

## 0.5.0

- Rappels sur le téléphone par l'application Home Assistant : chaque membre choisit son téléphone dans les réglages et peut envoyer une notification de test.
- Une fois par jour (9 h par défaut, réglable par un administrateur), une notification pour chaque tâche qui passe à « bientôt » ou « en retard ».

## 0.4.0

- Noter une intervention : date, kilométrage, tâches du plan réalisées, coût, prestataire, pièces et consommables.
- Les échéances des tâches réalisées repartent de l'intervention.
- Historique de chaque équipement, avec le total des coûts par année.
- Les pièces déjà utilisées sur l'équipement sont proposées à la saisie.

## 0.3.0

- Plan d'entretien de chaque équipement : tâches à refaire tous les N mois et/ou tous les N km, ou une seule fois à une date ou un kilométrage.
- Plans types proposés à la création d'un équipement (voiture, moto, vélo, chaudière, tondeuse…), à adapter.
- Échéances calculées, avec la date estimée d'après le rythme de kilométrage, et report d'une tâche.
- Tableau de bord : les tâches en retard puis à faire bientôt, tous équipements confondus.

## 0.2.0

- Liste des équipements de la maison, regroupés par famille (véhicules, vélos, maison, jardin), avec les équipements archivés à part.
- Fiche de chaque équipement : informations, notes, archivage et suppression.
- Relevés de kilométrage saisis en deux gestes depuis la fiche ; un relevé inférieur au précédent demande de confirmer qu'il s'agit d'une correction.

## 0.1.0

Première installation, encore presque vide :

- l'application s'ouvre depuis le menu latéral de Home Assistant et reconnaît le membre de la famille connecté, sans compte à créer ;
- les administrateurs sont désignés dans l'onglet Configuration de l'add-on.
