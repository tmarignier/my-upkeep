export const EQUIPMENT_FAMILIES = ['vehicle', 'light_mobility', 'home', 'garden'] as const;
export type EquipmentFamily = (typeof EQUIPMENT_FAMILIES)[number];

/** Equipment kinds, each in a family. hasOdometer is the default for new equipment. */
export const EQUIPMENT_KINDS = {
  car: { family: 'vehicle', hasOdometer: true },
  electric_car: { family: 'vehicle', hasOdometer: true },
  motorcycle: { family: 'vehicle', hasOdometer: true },
  scooter: { family: 'vehicle', hasOdometer: true },
  other_vehicle: { family: 'vehicle', hasOdometer: true },
  bike: { family: 'light_mobility', hasOdometer: false },
  ebike: { family: 'light_mobility', hasOdometer: false },
  kick_scooter: { family: 'light_mobility', hasOdometer: false },
  boiler: { family: 'home', hasOdometer: false },
  heat_pump: { family: 'home', hasOdometer: false },
  air_conditioner: { family: 'home', hasOdometer: false },
  fireplace: { family: 'home', hasOdometer: false },
  water_heater: { family: 'home', hasOdometer: false },
  washing_machine: { family: 'home', hasOdometer: false },
  dishwasher: { family: 'home', hasOdometer: false },
  smoke_detector: { family: 'home', hasOdometer: false },
  other_home: { family: 'home', hasOdometer: false },
  lawn_mower: { family: 'garden', hasOdometer: false },
  hedge_trimmer: { family: 'garden', hasOdometer: false },
  chainsaw: { family: 'garden', hasOdometer: false },
  power_tool: { family: 'garden', hasOdometer: false },
  other_garden: { family: 'garden', hasOdometer: false },
} as const satisfies Record<string, { family: EquipmentFamily; hasOdometer: boolean }>;

export type EquipmentKind = keyof typeof EQUIPMENT_KINDS;

export const EQUIPMENT_KIND_LIST = Object.keys(EQUIPMENT_KINDS) as EquipmentKind[];

export function isEquipmentKind(value: string): value is EquipmentKind {
  return Object.hasOwn(EQUIPMENT_KINDS, value);
}

export function familyOf(kind: EquipmentKind): EquipmentFamily {
  return EQUIPMENT_KINDS[kind].family;
}

export function kindsOfFamily(family: EquipmentFamily): EquipmentKind[] {
  return EQUIPMENT_KIND_LIST.filter((kind) => EQUIPMENT_KINDS[kind].family === family);
}

/** Key used to keep equipment names unique, ignoring case, accents and spaces. */
export function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('fr')
    .replace(/\s+/g, ' ')
    .trim();
}
