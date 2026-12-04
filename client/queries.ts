import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from './api.ts';
import type { EquipmentInput, ReadingInput } from '../shared/schemas.ts';

export const keys = {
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
    mutationFn: (input: EquipmentInput) =>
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
