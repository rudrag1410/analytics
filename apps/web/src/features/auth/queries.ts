'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MeResponse } from '@habitloop/contracts';
import { api } from '@/lib/api';

export const meKey = ['me'] as const;

export function useMe() {
  return useQuery({ queryKey: meKey, queryFn: api.me });
}

export function useProviders() {
  return useQuery({ queryKey: ['auth-providers'], queryFn: api.providers, staleTime: Infinity });
}

/** Put a freshly returned user in the cache (after signup, login, onboarding, settings). */
export function useSetMe() {
  const qc = useQueryClient();
  return (user: MeResponse) => qc.setQueryData(meKey, user);
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.logout,
    onSettled: () => qc.clear(),
  });
}
