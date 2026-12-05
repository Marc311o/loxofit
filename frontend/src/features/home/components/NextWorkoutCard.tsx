import { useState } from "react";
import AutoAwesomeRounded from "@mui/icons-material/AutoAwesomeRounded";
import EmojiEventsRounded from "@mui/icons-material/EmojiEventsRounded";
import { Box, Button, Card, LinearProgress, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useNavigate } from "react-router";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  useAbandonWorkout,
  useStartWorkout,
  useWorkout,
  useWorkoutQueue,
} from "@/features/workout/api";
import { isStale, minutesBetween, useFormatDay } from "@/features/workout/format";
import { useNow } from "@/features/workout/hooks";
import { setProgress } from "@/features/workout/sets";
import type { WorkoutDetail, WorkoutQueue } from "@/features/workout/types";
import { toast } from "@/lib/toast";
import { FONT_DISPLAY } from "@/styles/theme";

const TITLE = { fontFamily: FONT_DISPLAY, fontSize: { xs: 26, md: 30 }, fontWeight: 600 } as const;

/** The plan's progress at the bottom of the card. */
function PlanProgress({ queue }: { queue: WorkoutQueue }) {
  const { t } = useTranslation("home");
  return (
    <Stack spacing={0.75} sx={{ pt: 2, mt: 1, borderTop: 1, borderColor: "divider" }}>
      <Stack direction="row" sx={{ justifyContent: "space-between", gap: 2 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
          {queue.plan_name}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
          {t("next.planProgress", { done: queue.sessions_done, total: queue.sessions_total })}
        </Typography>
      </Stack>
      <LinearProgress
        variant="determinate"
        value={(100 * queue.sessions_done) / Math.max(1, queue.sessions_total)}
        aria-label={t("next.planProgressLabel")}
        sx={{ height: 6, borderRadius: 3 }}
      />
    </Stack>
  );
}

/** A workout in progress - fresh, or left open for hours. */
function CurrentWorkout({ workout, queue }: { workout: WorkoutDetail; queue: WorkoutQueue }) {
  const { t } = useTranslation(["home", "common"]);
  const navigate = useNavigate();
  const formatDay = useFormatDay();
  const now = useNow(60_000);
  const abandon = useAbandonWorkout(workout.id);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const stale = isStale(workout.started_at, now);
  const { done, total } = setProgress(workout);
  // nothing logged: there is nothing to finish, only to abandon
  const empty = done === 0;
  const sets = t("next.sets", { done, total });
  const open = () => navigate(`/workout/${workout.id}`);

  return (
    <>
      <Stack spacing={0.5}>
        <Typography variant="overline" color={stale ? "warning.main" : "primary.main"}>
          {stale ? t("next.staleLabel") : t("next.inProgressLabel")}
        </Typography>
        <Typography component="h2" sx={TITLE}>
          {workout.session_name}
        </Typography>
        <Typography color="text.secondary">
          {stale
            ? `${t("next.startedOn", { day: formatDay(workout.started_at) })} · ${sets}`
            : `${t("next.minutes", { count: minutesBetween(workout.started_at, new Date(now).toISOString()) })} · ${sets}`}
        </Typography>
        {stale && (
          <Typography variant="body2" color="text.secondary" sx={{ pt: 0.5 }}>
            {empty ? t("next.staleEmptyBody") : t("next.staleBody")}
          </Typography>
        )}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
        {stale && empty ? (
          <>
            <Button
              variant="contained"
              color="error"
              size="large"
              onClick={() => setConfirmAbandon(true)}
            >
              {t("next.abandon")}
            </Button>
            <Button size="large" onClick={open}>
              {t("next.open")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="contained" size="large" onClick={open}>
              {stale ? t("next.openStale") : t("next.resume")}
            </Button>
            {stale && (
              <Button color="error" size="large" onClick={() => setConfirmAbandon(true)}>
                {t("next.abandon")}
              </Button>
            )}
          </>
        )}
      </Stack>
      <PlanProgress queue={queue} />
      <ConfirmDialog
        open={confirmAbandon}
        title={t("next.abandonTitle")}
        description={t("next.abandonBody", { name: workout.session_name })}
        confirmLabel={t("next.abandon")}
        cancelLabel={t("actions.cancel")}
        destructive
        loading={abandon.isPending}
        onCancel={() => setConfirmAbandon(false)}
        onConfirm={() =>
          abandon.mutate(undefined, {
            onSuccess: () => {
              setConfirmAbandon(false);
              toast.success(t("next.abandoned"));
            },
          })
        }
      />
    </>
  );
}

/** The session the queue puts next. */
function NextSession({ queue }: { queue: WorkoutQueue }) {
  const { t } = useTranslation("home");
  const navigate = useNavigate();
  const start = useStartWorkout();
  const week = queue.current_week;
  const next = week?.sessions.find((s) => s.id === queue.next_session_id);

  if (!week || !next) {
    return (
      <>
        <Typography component="h2" sx={TITLE}>
          {t("next.noSessionTitle")}
        </Typography>
        <Button
          variant="contained"
          component={RouterLink}
          to="/workout"
          sx={{ alignSelf: "flex-start" }}
        >
          {t("next.toQueue")}
        </Button>
        <PlanProgress queue={queue} />
      </>
    );
  }

  const meta = [
    t("next.week", { week: week.week_number, total: queue.num_weeks }),
    week.is_deload ? t("next.deload") : null,
    `RIR ${week.rir}`,
    t("next.details", { count: next.exercise_count, minutes: next.estimated_minutes }),
  ].filter(Boolean);

  return (
    <>
      <Stack spacing={0.5}>
        <Typography variant="overline" color="primary.main">
          {t("next.label")}
        </Typography>
        <Typography component="h2" sx={TITLE}>
          {next.name}
        </Typography>
        <Typography color="text.secondary">{meta.join(" · ")}</Typography>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
        <Button
          variant="contained"
          size="large"
          loading={start.isPending}
          onClick={() =>
            start.mutate(next.id, { onSuccess: (workout) => navigate(`/workout/${workout.id}`) })
          }
        >
          {t("next.start")}
        </Button>
        <Button size="large" component={RouterLink} to="/workout">
          {t("next.wholeWeek")}
        </Button>
      </Stack>
      <PlanProgress queue={queue} />
    </>
  );
}

/** No plan yet, or the plan is done: where to get the next one. */
function NoPlan({ completedPlan }: { completedPlan?: string }) {
  const { t } = useTranslation("home");
  return (
    <>
      <Box sx={{ color: "primary.main", "& svg": { fontSize: 36 } }}>
        {completedPlan ? <EmojiEventsRounded /> : <AutoAwesomeRounded />}
      </Box>
      <Stack spacing={0.5}>
        <Typography component="h2" sx={TITLE}>
          {completedPlan ? t("next.completedTitle") : t("next.noPlanTitle")}
        </Typography>
        <Typography color="text.secondary">
          {completedPlan ? t("next.completedBody", { name: completedPlan }) : t("next.noPlanBody")}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
        <Button variant="contained" size="large" component={RouterLink} to="/plans/generate">
          {t("next.generate")}
        </Button>
        <Button size="large" component={RouterLink} to="/plans">
          {t("next.toPlans")}
        </Button>
      </Stack>
    </>
  );
}

/** The top of the Start page: what to do now. */
export function NextWorkoutCard() {
  const { t } = useTranslation(["home", "common"]);
  const queue = useWorkoutQueue();
  const current = useWorkout(queue.data?.workout_in_progress_id ?? null);

  let content;
  if (queue.isPending || (queue.data?.workout_in_progress_id && current.isPending)) {
    content = (
      <Stack spacing={1} aria-busy="true">
        <Skeleton width={120} />
        <Skeleton width="60%" height={44} />
        <Skeleton width="80%" />
        <Skeleton variant="rounded" width={180} height={44} sx={{ mt: 1 }} />
      </Stack>
    );
  } else if (queue.isError || current.isError) {
    content = (
      <>
        <Typography component="h2" sx={TITLE}>
          {t("next.loadError")}
        </Typography>
        <Button onClick={() => void queue.refetch()} sx={{ alignSelf: "flex-start" }}>
          {t("common:actions.tryAgain")}
        </Button>
      </>
    );
  } else if (queue.data === null) {
    content = <NoPlan />;
  } else if (current.data) {
    content = <CurrentWorkout workout={current.data} queue={queue.data} />;
  } else if (queue.data.completed) {
    content = <NoPlan completedPlan={queue.data.plan_name} />;
  } else {
    content = <NextSession queue={queue.data} />;
  }

  return (
    <Card
      component="section"
      aria-label={t("next.region")}
      sx={{ p: { xs: 2.5, md: 3.5 }, borderWidth: 2, borderColor: "primary.main" }}
    >
      <Stack spacing={2.5}>{content}</Stack>
    </Card>
  );
}
