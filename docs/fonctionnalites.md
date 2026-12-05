# Fonctionnalités

## Première version

### 0. Membres de la famille

Les comptes sont ceux de Home Assistant :

- Chaque membre de la famille se sert de son compte Home Assistant ; my-upkeep le reconnaît sans connexion supplémentaire.
- Les administrateurs sont désignés dans les options de l'add-on.
- Tous les membres partagent les mêmes équipements et voient les modifications des autres, avec le nom de la personne qui a saisi chaque intervention et chaque relevé.
- L'application s'ouvre depuis Home Assistant : sur iPhone dans l'application Home Assistant, sur ordinateur dans le navigateur.

### 1. Équipements

- Ajouter un équipement : nom (« Clio », « Vélo de Léa », « Chaudière »), type (voiture, moto, vélo, vélo électrique, chaudière, tondeuse…), marque, modèle, année ou date de mise en service, notes libres (immatriculation, numéro de série, taille des pneus, référence d'huile).
- Chaque type appartient à une famille : **véhicules**, **vélos et mobilité douce**, **maison et électroménager**, **jardin et outillage**. Les familles regroupent l'affichage.
- Indiquer si l'équipement a un **compteur kilométrique**. Oui par défaut pour les véhicules motorisés, au choix pour les vélos (compteur de vélo électrique), non pour le reste.
- Modifier un équipement, ou l'**archiver** quand il est vendu ou mis au rebut : il disparaît des échéances, son historique reste consultable.
- Supprimer un équipement saisi par erreur (avec son historique, après confirmation).

### 2. Relevés de kilométrage

- Saisir un relevé : date (aujourd'hui par défaut) et kilométrage. Une seule saisie, pensée pour être faite en sortant de la voiture.
- Un relevé est aussi enregistré automatiquement à chaque intervention qui indique un kilométrage.
- Un relevé inférieur au précédent est refusé, sauf correction explicite (compteur changé, erreur de saisie).
- L'application calcule le **rythme moyen** (km par jour) sur les relevés des 12 derniers mois, pour estimer la date à laquelle une échéance en kilomètres sera atteinte.
- La fiche de l'équipement affiche le dernier relevé et rappelle d'en saisir un s'il date de plus de 60 jours.

### 3. Plans d'entretien

- Chaque équipement a une liste de **tâches d'entretien** (vidange, contrôle technique, pneus, entretien chaudière, test des détecteurs de fumée…).
- Une tâche a une **périodicité** : tous les N mois, tous les N km, ou les deux. Avec les deux, l'échéance est atteinte **au premier des deux** (« vidange tous les 15 000 km ou tous les ans »).
- Une tâche peut aussi être **ponctuelle** : une seule échéance à une date ou un kilométrage donné (« courroie de distribution à 120 000 km », « fin de garantie »).
- Pour une tâche jamais faite, on indique quand elle a été faite la dernière fois, ou à partir de quand compter (date de mise en service, kilométrage d'achat).
- **Modèles par type** : à la création d'un équipement, l'application propose le plan type de son type (voiture thermique, vélo, chaudière gaz…). On garde, modifie ou retire chaque tâche. Le plan de l'équipement est une copie : modifier un modèle ne change pas les équipements existants.
- Les modèles fournis sont indicatifs : la fiche de chaque modèle rappelle de vérifier le carnet constructeur.

### 4. Échéances et tableau de bord

- Pour chaque tâche, l'application calcule la **prochaine échéance** à partir de la dernière intervention qui l'a couverte :
  - par date : date de la dernière intervention + périodicité ;
  - par kilométrage : kilométrage de la dernière intervention + périodicité, avec la date estimée d'après le rythme moyen ;
  - avec les deux : la plus proche des deux dates.
- Chaque tâche a un **état** : **en retard**, **bientôt** (dans les 30 jours ou les 1 000 km, réglable par tâche), ou **à jour**.
- Le **tableau de bord** (écran d'accueil) liste les tâches en retard puis bientôt dues, tous équipements confondus, de la plus urgente à la moins urgente. Chaque ligne indique l'équipement, la tâche, l'échéance (« le 12 mars » ou « à 75 000 km, vers le 12 mars ») et permet de noter l'intervention d'un toucher.
- Une échéance en kilomètres sans relevé récent est signalée comme **incertaine**, avec un bouton pour saisir un relevé.
- Une tâche peut être **reportée** (« fait le mois prochain ») : elle sort de « bientôt » jusqu'à la date choisie, sans fausser l'historique.

### 5. Interventions et historique

- Noter une **intervention** : équipement, date, kilométrage si l'équipement a un compteur, description, **tâches couvertes** (une révision peut couvrir vidange, filtre à air et plaquettes), **coût** total en euros et **prestataire** (garage, artisan, « moi-même »).
- **Pièces et consommables** : nom, référence et quantité (« Huile 5W30, Total Quartz, 4,5 L », « Pneus 205/55 R16 », « Filtre à huile PH5796 »). Les références déjà saisies pour l'équipement sont proposées à la saisie suivante.
- **Pièces jointes** : photos (facture, compteur, pièce changée) et PDF. Les photos sont réduites sur le téléphone avant l'envoi.
- Une intervention peut ne couvrir aucune tâche du plan (réparation, panne) : elle entre dans l'historique sans changer les échéances.
- **Historique** de chaque équipement : toutes ses interventions, de la plus récente à la plus ancienne, avec le total des coûts par année.
- Modifier ou supprimer une intervention recalcule les échéances des tâches qu'elle couvrait.

### 6. Pièces du véhicule (version 1.1)

Certaines pièces s'usent à leur rythme ou ne sont montées qu'une partie de l'année : pneus hiver et pneus été, chaîne de vélo, plaquettes de frein, batterie.

- Ajouter une **pièce** à un équipement : nom (suggestions : pneus hiver, chaîne, plaquettes…), notes (marque, dimensions, lieu de stockage), montée ou stockée.
- **Monter** ou **déposer** une pièce, avec la date et le kilométrage du véhicule (le dernier relevé à défaut). Monter les pneus hiver peut déposer les pneus été dans le même geste.
- Chaque pièce compte **ses propres kilomètres**, seulement quand elle est montée : « Pneus hiver : 12 400 km parcourus, stockés depuis le 2 avril ».
- Une pièce a ses **tâches d'entretien** (« Remplacer tous les 40 000 km de la pièce ou tous les 6 ans »), calculées sur ses propres kilomètres et présentes au tableau de bord et dans les notifications comme les autres.
- Une pièce usée ou vendue est **archivée** : ses tâches sortent des échéances. Les poses saisies par erreur se suppriment depuis la fiche de la pièce.

### 7. Notifications sur le téléphone

- Les rappels sont envoyés par **l'application Home Assistant** des téléphones (Companion App), y compris hors de la maison.
- Chaque membre choisit, dans son compte, le téléphone qui reçoit ses rappels parmi ceux connus de Home Assistant, ou aucun.
- Une fois par jour (9 h par défaut), l'application envoie une notification pour chaque tâche qui **vient de passer** à « bientôt » ou à « en retard ». Une tâche n'est pas notifiée deux fois pour le même état.
- Toucher la notification ouvre l'application.
- Un bouton « Envoyer une notification de test » vérifie le réglage.

## Plus tard (idées, non prioritaires)

- **Agenda** : ajouter les échéances à un agenda Home Assistant (agenda local ou Google Agenda), choisi par l'administrateur. Un événement « journée entière » serait créé quand une échéance passe à « bientôt ». Reporté après la V1 à cause de la [contrainte de l'agenda](architecture.md#agenda) : un événement créé ne peut pas être modifié si l'échéance change.
- **Édition des modèles** : l'administrateur modifie les modèles fournis et en crée de nouveaux. En V1, on ajuste le plan de chaque équipement après l'avoir créé.
- Capteurs dans Home Assistant (nombre de tâches en retard, prochaine échéance par véhicule) pour le tableau de bord et les automatisations.
- Lecture du kilométrage sur une photo du compteur.
- Plan d'entretien proposé par l'IA à partir de la marque et du modèle exacts.
- Lecture des factures pour préremplir l'intervention.
- Suivi des dépenses : total par équipement, par famille et par an, graphiques.
- Échéances en heures d'utilisation.
- Documents de l'équipement (notice, garantie, carte grise) en dehors des interventions.
- Export de l'historique d'un véhicule en PDF, pour la revente.
- Rappel de saisie du kilométrage déclenché par Home Assistant (voiture connectée, présence au garage).
