import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap, uploadAttachment } from './api.ts';
import { preparePhoto, uploadName } from './image-resize.ts';
import type {
  ComponentInput,
  EquipmentInput,
  InterventionInput,
  MountInput,
  NewComponentInput,
  NewEquipmentInput,
  ReadingInput,
  RemoveInput,
  TaskInput,
} from '../shared/schemas.ts';

export const keys = {
  dashboard: ['dashboard'] as const,
  templates: ['templates'] as const,
  homeAssistant: ['home-assistant'] as const,
  settings: ['settings'] as const,
  equipmentList: (archived: boolean) => ['equipment', 'list', archived] as const,
  equipment: (id: number) => ['equipment', id] as const,
  readings: (id: number) => ['equipment', id, 'readings'] as const,
  interventions: (id: number) => ['equipment', id, 'interventions'] as const,
  parts: (id: number) => ['equipment', id, 'parts'] as const,
  intervention: (id: number) => ['intervention', id] as const,
};

export function useEquipmentList(archived = false, enabled = true) {
  return useQuery({
    queryKey: keys.equipmentList(archived),
    queryFn: () => unwrap(api.equipment.$get({ query: { archived: archived ? '1' : '0' } })),
    enabled,
  });
}

export function useEquipment(id: number) {
  return useQuery({
    queryKey: keys.equipment(id),
    queryFn: () => unwrap(api.equipment[':id'].$get({ param: { id: String(id) } })),
  });
}

export function useReadings(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.readings(id),
    queryFn: () => unwrap(api.equipment[':id'].readings.$get({ param: { id: String(id) } })),
    enabled,
  });
}

/** Everything may change after a write: the lists are small, refetch them all. */
function useInvalidateAll() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

export function useSaveEquipment(id: number | null) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: EquipmentInput | NewEquipmentInput) =>
      id === null
        ? unwrap(api.equipment.$post({ json: input }))
        : unwrap(api.equipment[':id'].$put({ param: { id: String(id) }, json: input })),
    onSuccess: invalidate,
  });
}

export function useArchiveEquipment(id: number) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (archived: boolean) =>
      unwrap(api.equipment[':id'].archive.$post({ param: { id: String(id) }, json: { archived } })),
    onSuccess: invalidate,
  });
}

export function useDeleteEquipment(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.equipment[':id'].$delete({ param: { id: String(id) } })),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: keys.equipment(id) });
      return queryClient.invalidateQueries();
    },
  });
}

export function useAddReading(equipmentId: number) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: ReadingInput) =>
      unwrap(api.equipment[':id'].readings.$post({ param: { id: String(equipmentId) }, json: input })),
    onSuccess: invalidate,
  });
}

export function useDeleteReading() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (readingId: number) => unwrap(api.readings[':id'].$delete({ param: { id: String(readingId) } })),
    onSuccess: invalidate,
  });
}

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: () => unwrap(api.dashboard.$get()) });
}

export function useTemplates() {
  return useQuery({ queryKey: keys.templates, queryFn: () => unwrap(api.templates.$get()), staleTime: Infinity });
}

export function useSaveTask(equipmentId: number, taskId: number | null) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: TaskInput) =>
      taskId === null
        ? unwrap(api.equipment[':id'].tasks.$post({ param: { id: String(equipmentId) }, json: input }))
        : unwrap(api.tasks[':id'].$put({ param: { id: String(taskId) }, json: input })),
    onSuccess: invalidate,
  });
}

export function useDeleteTask() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (taskId: number) => unwrap(api.tasks[':id'].$delete({ param: { id: String(taskId) } })),
    onSuccess: invalidate,
  });
}

export function useSnoozeTask() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ taskId, until }: { taskId: number; until: string | null }) =>
      unwrap(api.tasks[':id'].snooze.$post({ param: { id: String(taskId) }, json: { until } })),
    onSuccess: invalidate,
  });
}

export function useInterventions(equipmentId: number) {
  return useQuery({
    queryKey: keys.interventions(equipmentId),
    queryFn: () => unwrap(api.equipment[':id'].interventions.$get({ param: { id: String(equipmentId) } })),
  });
}

export function useParts(equipmentId: number) {
  return useQuery({
    queryKey: keys.parts(equipmentId),
    queryFn: () => unwrap(api.equipment[':id'].parts.$get({ param: { id: String(equipmentId) } })),
  });
}

export function useIntervention(id: number) {
  return useQuery({
    queryKey: keys.intervention(id),
    queryFn: () => unwrap(api.interventions[':id'].$get({ param: { id: String(id) } })),
  });
}

export function useSaveIntervention(equipmentId: number, interventionId: number | null) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: InterventionInput) =>
      interventionId === null
        ? unwrap(api.equipment[':id'].interventions.$post({ param: { id: String(equipmentId) }, json: input }))
        : unwrap(api.interventions[':id'].$put({ param: { id: String(interventionId) }, json: input })),
    onSuccess: invalidate,
  });
}

export function useDeleteIntervention() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.interventions[':id'].$delete({ param: { id: String(id) } })),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: keys.intervention(id) });
      return queryClient.invalidateQueries();
    },
  });
}

export function useHomeAssistantStatus() {
  return useQuery({ queryKey: keys.homeAssistant, queryFn: () => unwrap(api['home-assistant'].status.$get()) });
}

export function useSettings() {
  return useQuery({ queryKey: keys.settings, queryFn: () => unwrap(api.settings.$get()) });
}

export function useSaveSettings() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (dailyRunHour: number) => unwrap(api.settings.$put({ json: { dailyRunHour } })),
    onSuccess: invalidate,
  });
}

export function useSetNotifyService() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (service: string | null) => unwrap(api.me['notify-service'].$put({ json: { service } })),
    onSuccess: invalidate,
  });
}

export function useNotifyTest() {
  return useMutation({ mutationFn: () => unwrap(api.me['notify-test'].$post({ json: {} })) });
}

/** Reduces photos, then uploads the files one by one. */
export function useUploadAttachments() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async ({ interventionId, files }: { interventionId: number; files: File[] }) => {
      for (const file of files) {
        const blob = await preparePhoto(file);
        await uploadAttachment(interventionId, blob, uploadName(file, blob));
      }
    },
    onSettled: invalidate,
  });
}

export function useDeleteAttachment() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.attachments[':id'].$delete({ param: { id: String(id) } })),
    onSuccess: invalidate,
  });
}

export function useSaveComponent(equipmentId: number, componentId: number | null) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: NewComponentInput | ComponentInput) =>
      componentId === null
        ? unwrap(api.equipment[':id'].components.$post({ param: { id: String(equipmentId) }, json: input }))
        : unwrap(api.components[':id'].$put({ param: { id: String(componentId) }, json: input })),
    onSuccess: invalidate,
  });
}

export function useArchiveComponent(componentId: number) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (archived: boolean) =>
      unwrap(api.components[':id'].archive.$post({ param: { id: String(componentId) }, json: { archived } })),
    onSuccess: invalidate,
  });
}

export function useDeleteComponent(componentId: number) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: () => unwrap(api.components[':id'].$delete({ param: { id: String(componentId) } })),
    onSuccess: invalidate,
  });
}

export function useMountComponent(componentId: number) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: MountInput) =>
      unwrap(api.components[':id'].mount.$post({ param: { id: String(componentId) }, json: input })),
    onSuccess: invalidate,
  });
}

export function useRemoveComponent(componentId: number) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: RemoveInput) =>
      unwrap(api.components[':id'].remove.$post({ param: { id: String(componentId) }, json: input })),
    onSuccess: invalidate,
  });
}

export function useDeleteMount() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (mountId: number) => unwrap(api['component-mounts'][':id'].$delete({ param: { id: String(mountId) } })),
    onSuccess: invalidate,
  });
}
