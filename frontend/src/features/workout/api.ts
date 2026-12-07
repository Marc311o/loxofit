import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError } from "@/lib/api";
import type { Page } from "@/lib/pagination";
import type {
  SetWrite,
  TrainingSummary,
  WorkoutDetail,
  WorkoutFinish,
  WorkoutQueue,
  WorkoutSummary,
} from "./types";

export const HISTORY_PAGE_SIZE = 5;

export const workoutKeys = {
  all: ["workouts"] as const,
  queue: () => [...workoutKeys.all, "queue"] as const,
  history: (page: number) => [...workoutKeys.all, "history", page] as const,
  detail: (id: string) => [...workoutKeys.all, "detail", id] as const,
  summary: () => [...workoutKeys.all, "summary"] as const,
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

/** One workout; nothing is fetched while `id` is null. */
export function useWorkout(id: string | null) {
  return useQuery({
    queryKey: workoutKeys.detail(id ?? ""),
    queryFn: () => api.get<WorkoutDetail>(`/workouts/${id}`),
    enabled: id !== null,
  });
}

/** Weeks start on Monday in the browser's time zone, not the server's. */
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export function useTrainingSummary() {
  return useQuery({
    queryKey: workoutKeys.summary(),
    queryFn: () =>
      api.get<TrainingSummary>(`/workouts/summary?tz=${encodeURIComponent(TIME_ZONE)}`),
  });
}

/** After a change to a workout: its detail in the cache, the queue and history refetched. */
export function useWorkoutChanged() {
  const queryClient = useQueryClient();
  return (workout?: WorkoutDetail) => {
    if (workout) queryClient.setQueryData(workoutKeys.detail(workout.id), workout);
    void queryClient.invalidateQueries({ queryKey: workoutKeys.queue() });
    void queryClient.invalidateQueries({ queryKey: [...workoutKeys.all, "history"] });
    void queryClient.invalidateQueries({ queryKey: workoutKeys.summary() });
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

type SetTarget = { loggedId: string; setNumber: number };

/** Creates or corrects one set - the same request twice changes nothing. */
export function useSaveSet(workoutId: string) {
  const onChanged = useWorkoutChanged();
  return useMutation({
    mutationFn: ({ loggedId, setNumber, set }: SetTarget & { set: SetWrite }) =>
      api.put<WorkoutDetail>(`/workouts/${workoutId}/exercises/${loggedId}/sets/${setNumber}`, set),
    onSuccess: onChanged,
  });
}

export function useDeleteSet(workoutId: string) {
  const onChanged = useWorkoutChanged();
  return useMutation({
    mutationFn: ({ loggedId, setNumber }: SetTarget) =>
      api.delete<WorkoutDetail>(`/workouts/${workoutId}/exercises/${loggedId}/sets/${setNumber}`),
    onSuccess: onChanged,
  });
}

type ExerciseSwap = {
  loggedId: string;
  exerciseId: number;
  /** Also in the plan: the same slot in every session not done yet. */
  inPlan: boolean;
};

/** Another exercise in this workout - and with `inPlan`, in the rest of the plan. */
export function useReplaceExercise(workoutId: string) {
  const onChanged = useWorkoutChanged();
  return useMutation({
    mutationFn: ({ loggedId, exerciseId, inPlan }: ExerciseSwap) =>
      api.put<WorkoutDetail>(`/workouts/${workoutId}/exercises/${loggedId}/exercise`, {
        exercise_id: exerciseId,
        in_plan: inPlan,
      }),
    onSuccess: onChanged,
  });
}

export function useFinishWorkout(workoutId: string) {
  const onChanged = useWorkoutChanged();
  return useMutation({
    mutationFn: (data: WorkoutFinish) =>
      api.post<WorkoutDetail>(`/workouts/${workoutId}/finish`, data),
    onSuccess: onChanged,
  });
}

/** Ends the workout without counting it - its session stays in the queue. */
export function useAbandonWorkout(workoutId: string) {
  const onChanged = useWorkoutChanged();
  return useMutation({
    mutationFn: () => api.post<WorkoutDetail>(`/workouts/${workoutId}/abandon`),
    onSuccess: onChanged,
  });
}
