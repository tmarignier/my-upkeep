import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from './api.ts';
import type { EquipmentInput, NewEquipmentInput, ReadingInput, TaskInput } from '../shared/schemas.ts';

export const keys = {
  dashboard: ['dashboard'] as const,
  templates: ['templates'] as const,
  equipmentList: (archived: boolean) => ['equipment', 'list', archived] as const,
  equipment: (id: number) => ['equipment', id] as const,
  readings: (id: number) => ['equipment', id, 'readings'] as const,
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
