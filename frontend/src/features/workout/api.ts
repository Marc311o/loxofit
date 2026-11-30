import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/lib/api";
import type { Page } from "@/lib/pagination";
import type { WorkoutDetail, WorkoutQueue, WorkoutSummary } from "./types";

export const HISTORY_PAGE_SIZE = 5;

export const workoutKeys = {
  all: ["workouts"] as const,
  queue: () => [...workoutKeys.all, "queue"] as const,
  history: (page: number) => [...workoutKeys.all, "history", page] as const,
  detail: (id: string) => [...workoutKeys.all, "detail", id] as const,
};

/** The active plan's progress, or `null` without an active plan (404 NO_ACTIVE_PLAN). */
export function useWorkoutQueue() {
  return useQuery({
    queryKey: workoutKeys.queue(),
    queryFn: async () => {
      try {
        return await api.get<WorkoutQueue>("/workouts/queue");
      } catch (error) {
        if (error instanceof ApiError && error.code === "NO_ACTIVE_PLAN") return null;
        throw error;
      }
    },
  });
}

export function useWorkoutHistory(page = 1) {
  return useQuery({
    queryKey: workoutKeys.history(page),
    queryFn: () =>
      api.get<Page<WorkoutSummary>>(`/workouts?page=${page}&size=${HISTORY_PAGE_SIZE}`),
  });
}

export function useWorkout(id: string) {
  return useQuery({
    queryKey: workoutKeys.detail(id),
    queryFn: () => api.get<WorkoutDetail>(`/workouts/${id}`),
  });
}

/** After a change to a workout: its detail in the cache, the queue and history refetched. */
export function useWorkoutChanged() {
  const queryClient = useQueryClient();
  return (workout?: WorkoutDetail) => {
    if (workout) queryClient.setQueryData(workoutKeys.detail(workout.id), workout);
    void queryClient.invalidateQueries({ queryKey: workoutKeys.queue() });
    void queryClient.invalidateQueries({ queryKey: [...workoutKeys.all, "history"] });
  };
}

export function useStartWorkout() {
  const onChanged = useWorkoutChanged();
  return useMutation({
    mutationFn: (planSessionId: string) =>
      api.post<WorkoutDetail>("/workouts", { plan_session_id: planSessionId }),
    onSuccess: onChanged,
  });
}

export function useCloseWeek() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<WorkoutQueue>("/workouts/queue/close-week"),
    onSuccess: (queue) => queryClient.setQueryData(workoutKeys.queue(), queue),
  });
}
