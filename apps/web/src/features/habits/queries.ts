'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import type { HabitListResponse, HabitResponse } from '@habitloop/contracts';
import { api } from '@/lib/api';

export const habitsKey = ['habits'] as const;

export function useHabits() {
  return useQuery({ queryKey: habitsKey, queryFn: api.habits });
}

function useReplaceHabit() {
  const qc = useQueryClient();
  return (habit: HabitResponse) =>
    qc.setQueryData<HabitListResponse>(habitsKey, (old) =>
      old ? { habits: old.habits.map((h) => (h.id === habit.id ? habit : h)) } : old,
    );
}

export function useCreateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createHabit,
    onSuccess: () => qc.invalidateQueries({ queryKey: habitsKey }),
  });
}

export function useCheckIn() {
  const replace = useReplaceHabit();
  return useMutation({
    mutationFn: (id: string) => api.checkIn(id),
    onSuccess: (res) => replace(res.habit),
  });
}

export function useUndoCheckIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, date }: { id: string; date: string }) => api.undoCheckIn(id, date),
    onSuccess: () => qc.invalidateQueries({ queryKey: habitsKey }),
  });
}

export function useArchiveHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.archiveHabit(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: habitsKey }),
  });
}
