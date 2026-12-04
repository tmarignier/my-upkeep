import type { EquipmentFamily, EquipmentKind } from '../shared/equipment.ts';

export const FAMILY_LABELS: Record<EquipmentFamily, string> = {
  vehicle: 'Véhicules',
  light_mobility: 'Vélos et mobilité douce',
  home: 'Maison et électroménager',
  garden: 'Jardin et outillage',
};

export const KIND_LABELS: Record<EquipmentKind, string> = {
  car: 'Voiture',
  electric_car: 'Voiture électrique',
  motorcycle: 'Moto',
  scooter: 'Scooter',
  other_vehicle: 'Autre véhicule',
  bike: 'Vélo',
  ebike: 'Vélo électrique',
  kick_scooter: 'Trottinette',
  boiler: 'Chaudière',
  heat_pump: 'Pompe à chaleur',
  air_conditioner: 'Climatisation',
  fireplace: 'Cheminée ou poêle',
  water_heater: 'Chauffe-eau',
  washing_machine: 'Lave-linge',
  dishwasher: 'Lave-vaisselle',
  smoke_detector: 'Détecteurs de fumée',
  other_home: 'Autre équipement de la maison',
  lawn_mower: 'Tondeuse',
  hedge_trimmer: 'Taille-haie',
  chainsaw: 'Tronçonneuse',
  power_tool: 'Outil électrique',
  other_garden: 'Autre outil de jardin',
};
