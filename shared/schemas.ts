import { z } from 'zod';
import { isIsoDate } from './dates.ts';
import type { TaskSchedule } from './schedule.ts';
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

const optionalCount = (max: number) =>
  z.number().int().min(1).max(max).nullish().transform((value) => value ?? null);
const optionalMileage = z.number().int().min(0).max(10_000_000).nullish().transform((value) => value ?? null);
const optionalDate = isoDateSchema.nullish().transform((value) => value ?? null);

export const taskInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    notes: optionalText(2000),
    intervalMonths: optionalCount(600),
    intervalKm: optionalCount(1_000_000),
    dueOn: optionalDate,
    dueMileage: optionalMileage,
    baselineOn: optionalDate,
    baselineMileage: optionalMileage,
    soonDays: z.number().int().min(0).max(365).default(30),
    soonKm: z.number().int().min(0).max(100_000).default(1000),
    /** The task concerns a component of the equipment: its km are the component's own. */
    componentId: z.number().int().positive().nullish().transform((value) => value ?? null),
  })
  .refine(
    (task) => {
      const periodic = task.intervalMonths !== null || task.intervalKm !== null;
      const oneOff = task.dueOn !== null || task.dueMileage !== null;
      return periodic !== oneOff;
    },
    { message: 'A task needs an interval, or a one-off due date or mileage, but not both' },
  );
export type TaskInput = z.input<typeof taskInputSchema>;
export type TaskValues = z.output<typeof taskInputSchema>;

export const newEquipmentInputSchema = equipmentInputSchema.extend({
  /** Initial maintenance plan, usually copied from a template. */
  tasks: z.array(taskInputSchema).max(50).default([]),
});
export type NewEquipmentInput = z.input<typeof newEquipmentInputSchema>;

export const snoozeInputSchema = z.object({ until: isoDateSchema.nullable() });

export type MaintenanceTask = {
  id: number;
  equipmentId: number;
  position: number;
  name: string;
  notes: string | null;
  intervalMonths: number | null;
  intervalKm: number | null;
  dueOn: string | null;
  dueMileage: number | null;
  baselineOn: string | null;
  baselineMileage: number | null;
  soonDays: number;
  soonKm: number;
  snoozedUntil: string | null;
  /** Component the task concerns; its mileages are then the component's own km. */
  componentId: number | null;
  componentName: string | null;
  lastDone: { interventionId: number; doneOn: string; mileage: number | null } | null;
  schedule: TaskSchedule;
};

export const componentInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  notes: optionalText(2000),
});
export type ComponentInput = z.input<typeof componentInputSchema>;

export const newComponentInputSchema = componentInputSchema.extend({
  /** Mounted on the equipment when created, on this day and at this vehicle mileage. */
  mount: z.object({ on: isoDateSchema, mileage: optionalMileage }).nullish().transform((value) => value ?? null),
});
export type NewComponentInput = z.input<typeof newComponentInputSchema>;

export const mountInputSchema = z.object({
  on: isoDateSchema,
  /** Vehicle mileage; the reading of that day is used when absent. */
  mileage: optionalMileage,
  /** Mounted components removed at the same time (summer tyres replaced by winter tyres). */
  removeIds: z.array(z.number().int().positive()).max(20).default([]),
});
export type MountInput = z.input<typeof mountInputSchema>;

export const removeInputSchema = z.object({ on: isoDateSchema, mileage: optionalMileage });
export type RemoveInput = z.input<typeof removeInputSchema>;

export type ComponentMount = {
  id: number;
  mountedOn: string;
  mountedMileage: number | null;
  removedOn: string | null;
  removedMileage: number | null;
};

export type Component = {
  id: number;
  equipmentId: number;
  name: string;
  notes: string | null;
  mounted: boolean;
  /** Km travelled while mounted, or null without odometer. */
  mileage: number | null;
  /** Mount periods, most recent first. */
  mounts: ComponentMount[];
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EquipmentDetail = Equipment & { tasks: MaintenanceTask[]; components: Component[] };

export type DashboardItem = {
  equipment: Pick<Equipment, 'id' | 'name' | 'kind' | 'hasOdometer'>;
  task: MaintenanceTask;
};

export type TemplateTask = {
  name: string;
  intervalMonths: number | null;
  intervalKm: number | null;
  notes: string | null;
};

export type Template = {
  id: number;
  kind: EquipmentKind;
  name: string;
  isBuiltin: boolean;
  tasks: TemplateTask[];
};

export const partInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  reference: optionalText(120),
  quantity: optionalText(40),
});
export type PartInput = z.input<typeof partInputSchema>;
export type Part = z.output<typeof partInputSchema>;

export const interventionInputSchema = z.object({
  doneOn: isoDateSchema,
  mileage: optionalMileage,
  description: z.string().trim().min(1).max(2000),
  taskIds: z.array(z.number().int().positive()).max(50).default([]),
  costCents: z.number().int().min(0).max(100_000_000).nullish().transform((value) => value ?? null),
  provider: optionalText(120),
  parts: z.array(partInputSchema).max(50).default([]),
  /** Accepts a mileage lower than an earlier reading (odometer replaced, typing error). */
  correction: z.boolean().optional().default(false),
});
export type InterventionInput = z.input<typeof interventionInputSchema>;
export type InterventionValues = z.output<typeof interventionInputSchema>;

export type Intervention = {
  id: number;
  equipmentId: number;
  doneOn: string;
  mileage: number | null;
  description: string;
  costCents: number | null;
  provider: string | null;
  userName: string | null;
  tasks: { id: number; name: string }[];
  parts: Part[];
  attachments: Attachment[];
  createdAt: string;
  updatedAt: string;
};

export const ATTACHMENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export type AttachmentType = (typeof ATTACHMENT_TYPES)[number];
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type Attachment = {
  id: number;
  fileName: string;
  contentType: AttachmentType;
  sizeBytes: number;
  userName: string | null;
  createdAt: string;
};

export type InterventionHistory = {
  interventions: Intervention[];
  /** Total cost per year, most recent year first. */
  yearlyCosts: { year: string; costCents: number; count: number }[];
};

export const notifyServiceInputSchema = z.object({
  service: z.string().regex(/^mobile_app_[a-z0-9_]+$/).nullable(),
});

export const settingsInputSchema = z.object({
  dailyRunHour: z.number().int().min(0).max(23),
});

export type Settings = {
  dailyRunHour: number;
  lastDailyRunOn: string | null;
  /** Total size of the attachments, in bytes. */
  attachmentsBytes: number;
};

export type HomeAssistantStatus = {
  enabled: boolean;
  /** Home Assistant could not be reached. */
  error: boolean;
  phones: { service: string; name: string }[];
};
