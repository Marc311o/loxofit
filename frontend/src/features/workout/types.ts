/** Mirrors the backend's workouts domain (`/api/v1/workouts`). Loads are decimal strings. */

export type WorkoutStatus = "in_progress" | "finished" | "abandoned" | "skipped";
export type SessionState = "pending" | "in_progress" | "finished" | "skipped";

export type LoggedSet = {
  set_number: number;
  weight_kg: string;
  reps: number;
  rir: number | null;
  completed_at: string;
};

export type WarmupSet = {
  percent: number;
  reps: number;
  weight_kg: string | null;
};

export type LoggedExercise = {
  id: string;
  position: number;
  exercise_id: number;
  prescribed_exercise_id: string | null;
  target_sets: number;
  target_rep_min: number;
  target_rep_max: number;
  target_rir: number;
  /** For bodyweight exercises: the load added to the body. */
  suggested_weight_kg: string | null;
  /** Share of the body weight the exercise moves; null - external load only. */
  bodyweight_factor: string | null;
  rest_seconds: number | null;
  warm_up: boolean;
  warmup_sets: WarmupSet[];
  sets: LoggedSet[];
};

export type WorkoutSummary = {
  id: string;
  status: WorkoutStatus;
  session_name: string;
  plan_session_id: string | null;
  started_at: string;
  finished_at: string | null;
  session_rpe: number | null;
};

export type WorkoutDetail = WorkoutSummary & {
  week_number: number | null;
  is_deload: boolean | null;
  body_weight_kg: string | null;
  notes: string | null;
  exercises: LoggedExercise[];
};

export type QueueSession = {
  id: string;
  name: string;
  position: number;
  exercise_count: number;
  estimated_minutes: number;
  state: SessionState;
};

export type QueueWeek = {
  week_number: number;
  is_deload: boolean;
  rir: number;
  sessions: QueueSession[];
};

export type WorkoutQueue = {
  plan_id: string;
  plan_name: string;
  num_weeks: number;
  sessions_done: number;
  sessions_total: number;
  completed: boolean;
  current_week: QueueWeek | null;
  next_session_id: string | null;
  workout_in_progress_id: string | null;
};

export type SetWrite = { weight_kg: string; reps: number; rir: number | null };
export type WorkoutFinish = { session_rpe: number | null; notes: string | null };

export type TrainingWeek = {
  /** Monday of the week, "2026-11-30". */
  week_start: string;
  workouts: number;
  sets: number;
};

export type ExerciseProgress = {
  exercise_id: number;
  previous_e1rm_kg: string;
  e1rm_kg: string;
  changed_at: string;
};

export type TrainingSummary = {
  /** The last weeks, oldest first - the current one last. */
  weeks: TrainingWeek[];
  progress: ExerciseProgress[];
};
