import type { LoggedExercise, LoggedSet, WorkoutDetail } from "./types";

/** The backend's cap on sets per exercise. */
export const MAX_SETS = 10;

/** RIR buttons: 0-3, and "4+" for anything further from failure. */
export const RIR_OPTIONS = [0, 1, 2, 3, 4] as const;

export const isBodyweight = (exercise: LoggedExercise) => exercise.bodyweight_factor !== null;

export const isDone = (exercise: LoggedExercise) => exercise.sets.length >= exercise.target_sets;

/** The exercise to show expanded: the first one still short of its sets. */
export function firstOpenExercise(workout: WorkoutDetail): LoggedExercise | undefined {
  return workout.exercises.find((e) => !isDone(e));
}

export function setProgress(workout: WorkoutDetail) {
  return {
    done: workout.exercises.reduce((sum, e) => sum + e.sets.length, 0),
    total: workout.exercises.reduce((sum, e) => sum + e.target_sets, 0),
  };
}

/** Rows to show: the planned sets plus the ones the user added, and every logged one. */
export function rowCount(exercise: LoggedExercise, added: number): number {
  const highest = Math.max(0, ...exercise.sets.map((s) => s.set_number));
  return Math.min(MAX_SETS, Math.max(exercise.target_sets + added, highest));
}

export function setAt(exercise: LoggedExercise, setNumber: number): LoggedSet | undefined {
  return exercise.sets.find((s) => s.set_number === setNumber);
}

/**
 * What an empty row proposes - a tap on the tick takes it as is.
 * Load: the last logged set before this one, else the engine's suggestion
 * (0 for a bodyweight exercise without one). Reps: the middle of the range.
 */
export function proposal(exercise: LoggedExercise, setNumber: number) {
  const before = exercise.sets
    .filter((s) => s.set_number < setNumber)
    .sort((a, b) => b.set_number - a.set_number)[0];
  const weight =
    before?.weight_kg ?? exercise.suggested_weight_kg ?? (isBodyweight(exercise) ? "0" : null);
  return {
    weight,
    reps: Math.round((exercise.target_rep_min + exercise.target_rep_max) / 2),
  };
}
