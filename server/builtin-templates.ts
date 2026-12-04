// Maintenance plans provided with the app, inserted by a migration. The
// intervals are indicative: check the manufacturer's service book and the
// regulations. A published template is never changed by a later migration;
// new templates go in a new migration.
import type { EquipmentKind } from '../shared/equipment.ts';

export type BuiltinTemplateTask = {
  name: string;
  intervalMonths: number | null;
  intervalKm: number | null;
  notes: string | null;
};

export type BuiltinTemplate = {
  kind: EquipmentKind;
  name: string;
  tasks: BuiltinTemplateTask[];
};

function t(name: string, intervalMonths: number | null, intervalKm: number | null, notes: string | null = null): BuiltinTemplateTask {
  return { name, intervalMonths, intervalKm, notes };
}

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    kind: 'car',
    name: 'Voiture thermique',
    tasks: [
      t('Vidange et filtre à huile', 12, 15000),
      t('Filtre à air', 24, 30000),
      t("Filtre d'habitacle", 12, 15000),
      t('Liquide de frein', 24, null),
      t('Contrôle des freins (plaquettes, disques)', 12, 20000),
      t('Contrôle des pneus (usure, pression)', 6, 10000),
      t('Liquide de refroidissement', 48, null),
      t('Bougies ou filtre à gazole', 48, 60000, 'Bougies pour un moteur essence, filtre à gazole pour un diesel.'),
      t('Courroie de distribution', 72, 120000, 'Périodicité très variable selon le moteur : vérifier le carnet. Certains moteurs ont une chaîne.'),
      t('Contrôle technique', 24, null, 'Premier contrôle dans les 6 mois avant les 4 ans de la voiture, puis tous les 2 ans.'),
    ],
  },
  {
    kind: 'electric_car',
    name: 'Voiture électrique',
    tasks: [
      t('Révision constructeur', 24, 30000),
      t("Filtre d'habitacle", 12, 15000),
      t('Liquide de frein', 24, null),
      t('Contrôle des pneus (usure, pression, permutation)', 6, 10000),
      t('Contrôle technique', 24, null, 'Premier contrôle dans les 6 mois avant les 4 ans de la voiture, puis tous les 2 ans.'),
    ],
  },
  {
    kind: 'motorcycle',
    name: 'Moto',
    tasks: [
      t('Vidange et filtre à huile', 12, 6000),
      t('Graissage et tension de la chaîne', null, 1000),
      t('Kit chaîne (contrôle)', 12, 10000),
      t('Liquide de frein', 24, null),
      t('Contrôle des pneus', 6, 5000),
      t('Contrôle technique', 36, null, 'Vérifier le calendrier en vigueur pour les deux-roues motorisés.'),
    ],
  },
  {
    kind: 'scooter',
    name: 'Scooter',
    tasks: [
      t('Vidange', 12, 5000),
      t('Courroie de variateur', null, 20000),
      t('Liquide de frein', 24, null),
      t('Contrôle des pneus', 6, 5000),
    ],
  },
  {
    kind: 'bike',
    name: 'Vélo',
    tasks: [
      t('Révision générale', 12, null),
      t('Nettoyage et graissage de la chaîne', 3, null),
      t('Contrôle des freins', 6, null),
    ],
  },
  {
    kind: 'ebike',
    name: 'Vélo électrique',
    tasks: [
      t('Révision générale', 12, null),
      t('Nettoyage et graissage de la chaîne', 3, null),
      t('Contrôle des freins', 6, null),
      t('Mise à jour et diagnostic du moteur', 24, null),
    ],
  },
  {
    kind: 'kick_scooter',
    name: 'Trottinette',
    tasks: [t('Révision générale', 12, null), t('Contrôle des pneus et des freins', 6, null)],
  },
  {
    kind: 'boiler',
    name: 'Chaudière gaz ou fioul',
    tasks: [
      t('Entretien annuel', 12, null, "Obligatoire pour les chaudières de 4 à 400 kW. Garder l'attestation."),
      t('Ramonage du conduit', 12, null),
    ],
  },
  {
    kind: 'heat_pump',
    name: 'Pompe à chaleur',
    tasks: [
      t('Entretien par un professionnel', 24, null, 'Obligatoire tous les 2 ans pour les pompes à chaleur de 4 à 70 kW.'),
      t('Nettoyage des filtres', 6, null),
    ],
  },
  {
    kind: 'air_conditioner',
    name: 'Climatisation',
    tasks: [t('Nettoyage des filtres', 6, null), t('Entretien par un professionnel', 24, null)],
  },
  {
    kind: 'fireplace',
    name: 'Cheminée ou poêle à bois',
    tasks: [t('Ramonage', 12, null, 'Souvent deux fois par an, dont une pendant la période de chauffe : vérifier le règlement local.')],
  },
  {
    kind: 'water_heater',
    name: 'Chauffe-eau',
    tasks: [
      t('Manœuvre du groupe de sécurité', 6, null),
      t('Détartrage et contrôle de l\'anode', 24, null),
    ],
  },
  {
    kind: 'washing_machine',
    name: 'Lave-linge',
    tasks: [t('Nettoyage du filtre de vidange', 3, null), t("Cycle d'entretien à vide", 1, null)],
  },
  {
    kind: 'dishwasher',
    name: 'Lave-vaisselle',
    tasks: [t('Nettoyage des filtres', 1, null), t('Nettoyage des bras de lavage', 6, null)],
  },
  {
    kind: 'smoke_detector',
    name: 'Détecteurs de fumée',
    tasks: [
      t('Test des détecteurs', 6, null),
      t('Remplacement des détecteurs', 120, null, 'Durée de vie indiquée sur le détecteur, souvent 10 ans.'),
    ],
  },
  {
    kind: 'lawn_mower',
    name: 'Tondeuse thermique',
    tasks: [
      t('Vidange', 12, null),
      t('Affûtage de la lame', 12, null),
      t('Filtre à air', 12, null),
      t('Bougie', 24, null),
    ],
  },
  {
    kind: 'hedge_trimmer',
    name: 'Taille-haie',
    tasks: [t('Nettoyage, affûtage et graissage des lames', 12, null)],
  },
  {
    kind: 'chainsaw',
    name: 'Tronçonneuse',
    tasks: [t('Affûtage de la chaîne', 3, null), t('Filtre à air', 12, null), t('Révision', 12, null)],
  },
];
