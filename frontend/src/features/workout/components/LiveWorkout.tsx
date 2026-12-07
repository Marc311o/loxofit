import { useCallback, useState } from "react";
import { Button, FormControlLabel, Stack, Switch, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { ExerciseInfoDialog } from "@/features/plan/components/ExerciseInfoDialog";
import { ExercisePickerDialog } from "@/features/plan/components/ExercisePickerDialog";
import { useExerciseDetails } from "@/features/plan/useExerciseDetails";
import { useLocalizedName } from "@/i18n/useLocalized";
import { toast } from "@/lib/toast";
import { useAbandonWorkout, useFinishWorkout, useReplaceExercise } from "../api";
import { formatClock, isStale, useFormatDay } from "../format";
import { useNow, useWakeLock } from "../hooks";
import { firstOpenExercise, isDone, setAt, setProgress } from "../sets";
import type { LoggedExercise, WorkoutDetail } from "../types";
import { ExerciseCard } from "./ExerciseCard";
import { FinishDialog } from "./FinishDialog";
import { RestTimerBar, type Rest } from "./RestTimerBar";
import { WorkoutHeader } from "./WorkoutHeader";
import { planKeys } from "@/features/plan/api.ts";
import { useQueryClient } from "@tanstack/react-query";

const REST_EXTENSION_S = 15;

/** Epoch ms `seconds` from now. */
const secondsFromNow = (seconds: number) => Date.now() + seconds * 1000;

/** A workout in progress: the exercises one under another, the current one open. */
export function LiveWorkout({ workout }: { workout: WorkoutDetail }) {
  const { t } = useTranslation("workout");
  const navigate = useNavigate();
  const localizedName = useLocalizedName();
  const { details } = useExerciseDetails(workout.exercises.map((e) => e.exercise_id));
  const replace = useReplaceExercise(workout.id);
  const finish = useFinishWorkout(workout.id);
  const abandon = useAbandonWorkout(workout.id);
  const now = useNow(1000);
  const formatDay = useFormatDay();

  useWakeLock(true);

  // undefined - follow the workout: the first exercise still short of its sets
  const [expandedId, setExpandedId] = useState<string | null | undefined>(undefined);
  const [warmupTicks, setWarmupTicks] = useState<Record<string, number[]>>({});
  const [rest, setRest] = useState<Rest | null>(null);
  const [swapping, setSwapping] = useState<LoggedExercise | null>(null);
  const [swapInPlan, setSwapInPlan] = useState(false);
  const queryClient = useQueryClient();
  const [infoId, setInfoId] = useState<number | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);

  const swappingGroup = swapping ? details.get(swapping.exercise_id)?.main_group : undefined;
  const openId = expandedId === undefined ? (firstOpenExercise(workout)?.id ?? null) : expandedId;
  const progress = setProgress(workout);
  const elapsedS = (now - Date.parse(workout.started_at)) / 1000;
  const stale = isStale(workout.started_at, now);
  const nameOf = (exercise: LoggedExercise) => {
    const detail = details.get(exercise.exercise_id);
    return detail ? localizedName(detail) : "";
  };

  const onSetLogged = (updated: WorkoutDetail, loggedId: string) => {
    const exercise = updated.exercises.find((e) => e.id === loggedId);
    if (!exercise) return;
    if (isDone(exercise)) setExpandedId(undefined);

    const next = isDone(exercise) ? firstOpenExercise(updated) : exercise;
    if (!next || !exercise.rest_seconds) {
      setRest(null);
      return;
    }
    let nextSet = 1;
    while (setAt(next, nextSet)) nextSet += 1;
    setRest({
      endsAt: secondsFromNow(exercise.rest_seconds),
      seconds: exercise.rest_seconds,
      nextId: next.id,
      nextSet: next.id === exercise.id ? nextSet : null,
    });
  };

  // from the workout as it is now: a swap during the rest renames what comes next
  const restNext = (r: Rest) => {
    if (r.nextSet !== null) return t("rest.nextSet", { number: r.nextSet });
    const next = workout.exercises.find((e) => e.id === r.nextId);
    return next ? t("rest.nextExercise", { name: nameOf(next) }) : "";
  };

  const dismissRest = useCallback(() => setRest(null), []);

  const toggleWarmup = (loggedId: string, index: number) =>
    setWarmupTicks((ticks) => {
      const current = ticks[loggedId] ?? [];
      return {
        ...ticks,
        [loggedId]: current.includes(index)
          ? current.filter((i) => i !== index)
          : [...current, index],
      };
    });

  // mutateAsync: the per-call callbacks of mutate() die with this component, which
  // unmounts as soon as the cache says the workout is over
  const leave = (ending: Promise<unknown>, message: string) =>
    ending.then(
      () => {
        toast.success(message);
        navigate("/workout", { replace: true });
      },
      () => undefined, // the error toast comes from the query client
    );

  const rir = workout.exercises[0]?.target_rir;
  const meta = [
    workout.week_number && t("live.week", { week: workout.week_number }),
    workout.is_deload && t("queue.deload"),
    rir !== undefined && `RIR ${rir}`,
    stale ? t("live.startedOn", { day: formatDay(workout.started_at) }) : formatClock(elapsedS),
  ].filter(Boolean);

  return (
    <>
      <WorkoutHeader
        title={workout.session_name}
        meta={meta.join(" · ")}
        onBack={() => navigate("/workout")}
        progress={progress}
        action={
          <Button variant="contained" onClick={() => setFinishOpen(true)}>
            {t("live.finish")}
          </Button>
        }
      />

      <Stack spacing={1.5} sx={{ pb: rest ? "120px" : 4 }}>
        {workout.exercises.map((exercise) => (
          <ExerciseCard
            key={exercise.id}
            workoutId={workout.id}
            exercise={exercise}
            detail={details.get(exercise.exercise_id)}
            expanded={exercise.id === openId}
            onToggle={() => setExpandedId(exercise.id === openId ? null : exercise.id)}
            warmupTicks={new Set(warmupTicks[exercise.id])}
            onWarmupTick={(index) => toggleWarmup(exercise.id, index)}
            onSetLogged={(updated) => onSetLogged(updated, exercise.id)}
            onSwap={() => {
              setSwapInPlan(false);
              setSwapping(exercise);
            }}
            onInfo={() => setInfoId(exercise.exercise_id)}
          />
        ))}
      </Stack>

      {rest && (
        <RestTimerBar
          rest={rest}
          next={restNext(rest)}
          onExtend={() =>
            setRest(
              (r) =>
                r && {
                  ...r,
                  endsAt: r.endsAt + REST_EXTENSION_S * 1000,
                  seconds: r.seconds + REST_EXTENSION_S,
                },
            )
          }
          onDismiss={dismissRest}
        />
      )}

      {finishOpen && (
        <FinishDialog
          setsDone={progress.done}
          setsTotal={progress.total}
          minutes={Math.max(1, Math.round(elapsedS / 60))}
          stale={stale}
          finishing={finish.isPending}
          abandoning={abandon.isPending}
          onFinish={(data) => void leave(finish.mutateAsync(data), t("finish.saved"))}
          onAbandon={() => void leave(abandon.mutateAsync(), t("finish.abandoned"))}
          onClose={() => setFinishOpen(false)}
        />
      )}

      {swapping && (
        <ExercisePickerDialog
          title={t("swap.title", { exercise: nameOf(swapping) })}
          suggestedHint={t("swap.hint")}
          excludedIds={
            new Set(workout.exercises.filter((e) => e.id !== swapping.id).map((e) => e.exercise_id))
          }
          suggestedGroups={swappingGroup ? [swappingGroup] : []}
          initialGroup={swappingGroup}
          footer={
            // only an exercise that came from the plan has a place there to swap
            swapping.prescribed_exercise_id && (
              <FormControlLabel
                control={
                  <Switch
                    checked={swapInPlan}
                    onChange={(event) => setSwapInPlan(event.target.checked)}
                  />
                }
                label={
                  <Stack>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {t("swap.inPlan")}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {t("swap.inPlanHint", { session: workout.session_name })}
                    </Typography>
                  </Stack>
                }
              />
            )
          }
          onPick={(exerciseId) =>
            replace.mutate(
              { loggedId: swapping.id, exerciseId, inPlan: swapInPlan },
              {
                onSuccess: () => {
                  if (swapInPlan) {
                    void queryClient.invalidateQueries({ queryKey: planKeys.all });
                    toast.success(t("swap.inPlanDone", { session: workout.session_name }));
                  }
                  setSwapping(null);
                },
              },
            )
          }
          onClose={() => setSwapping(null)}
        />
      )}

      {infoId !== null && (
        <ExerciseInfoDialog exerciseId={infoId} onClose={() => setInfoId(null)} />
      )}
    </>
  );
}
