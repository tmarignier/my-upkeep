import { z } from 'zod';
import { isIsoDate } from './dates.ts';
import { EQUIPMENT_KIND_LIST, type EquipmentFamily, type EquipmentKind } from './equipment.ts';

export const meResponseSchema = z.object({
  id: z.number().int(),
  username: z.string(),
  displayName: z.string(),
  isAdmin: z.boolean(),
  notifyService: z.string().nullable(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const isoDateSchema = z.string().refine(isIsoDate, { message: 'Expected a date YYYY-MM-DD' });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

export const equipmentInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(EQUIPMENT_KIND_LIST as [EquipmentKind, ...EquipmentKind[]]),
  brand: optionalText(80),
  model: optionalText(80),
  inServiceOn: isoDateSchema.nullish().transform((value) => value ?? null),
  hasOdometer: z.boolean(),
  notes: optionalText(2000),
});
export type EquipmentInput = z.input<typeof equipmentInputSchema>;
export type EquipmentValues = z.output<typeof equipmentInputSchema>;

export const archiveInputSchema = z.object({ archived: z.boolean() });

export const readingInputSchema = z.object({
  readOn: isoDateSchema,
  mileage: z.number().int().min(0).max(10_000_000),
  /** Accepts a reading lower than the previous one (odometer replaced, typing error). */
  correction: z.boolean().optional().default(false),
});
export type ReadingInput = z.input<typeof readingInputSchema>;

export type Reading = {
  id: number;
  readOn: string;
  mileage: number;
  userName: string | null;
  interventionId: number | null;
  createdAt: string;
};

export type Equipment = {
  id: number;
  name: string;
  kind: EquipmentKind;
  family: EquipmentFamily;
  brand: string | null;
  model: string | null;
  inServiceOn: string | null;
  hasOdometer: boolean;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastReading: Reading | null;
};
