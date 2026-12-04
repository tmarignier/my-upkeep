import { useQuery } from '@tanstack/react-query';
import { api, unwrap } from './api.ts';

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => unwrap(api.me.$get()),
    staleTime: 5 * 60 * 1000,
  });
}
