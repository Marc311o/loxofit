import { useState } from "react";
import CheckRounded from "@mui/icons-material/CheckRounded";
import FiberManualRecordRounded from "@mui/icons-material/FiberManualRecordRounded";
import SkipNextRounded from "@mui/icons-material/SkipNextRounded";
import {
  Box,
  Button,
  Card,
  LinearProgress,
  Stack,
  Typography,
  type SxProps,
  type Theme,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FONT_DISPLAY } from "@/styles/theme";
import { useCloseWeek, useStartWorkout, useWorkout } from "../api";
import type { QueueSession, WorkoutQueue } from "../types";
import { useNow } from "@/features/workout/hooks.ts";
import { isStale, useFormatDay } from "@/features/workout/format.ts";

const DOT: SxProps<Theme> = {
  width: 28,
  height: 28,
  borderRadius: "50%",
  display: "grid",
  placeItems: "center",
  flexShrink: 0,
};

function StateDot({ session, isNext }: { session: QueueSession; isNext: boolean }) {
  switch (session.state) {
    case "finished":
      return (
        <Box sx={{ ...DOT, bgcolor: "primary.light", color: "primary.main" }}>
          <CheckRounded sx={{ fontSize: 18 }} />
        </Box>
      );
    case "skipped":
      return (
        <Box sx={{ ...DOT, bgcolor: "action.hover", color: "text.secondary" }}>
          <SkipNextRounded sx={{ fontSize: 18 }} />
        </Box>
      );
    case "in_progress":
      return (
        <Box sx={{ ...DOT, bgcolor: "primary.main", color: "common.white" }}>
          <FiberManualRecordRounded sx={{ fontSize: 12 }} />
        </Box>
      );
    default:
      return (
        <Box
          sx={{
            ...DOT,
            border: isNext ? 2 : 1,
            borderColor: isNext ? "primary.main" : "divider",
          }}
        >
          {isNext && (
            <Box sx={{ width: 12, height: 12, borderRadius: "50%", bgcolor: "primary.main" }} />
          )}
        </Box>
      );
  }
}

/** The current week of the active plan: its sessions, and where to go next. */
export function QueueCard({ queue }: { queue: WorkoutQueue }) {
  const { t } = useTranslation(["workout", "common"]);
  const navigate = useNavigate();
  const start = useStartWorkout();
  const closeWeek = useCloseWeek();
  const [confirmClose, setConfirmClose] = useState(false);
  const current = useWorkout(queue.workout_in_progress_id);
  const now = useNow(60_000);
  const formatDay = useFormatDay();

  const week = queue.current_week;
  if (!week) return null;

  const inProgressId = queue.workout_in_progress_id;
  const next = week.sessions.find((s) => s.id === queue.next_session_id);
  const startSession = (sessionId: string) =>
    start.mutate(sessionId, { onSuccess: (workout) => navigate(`/workout/${workout.id}`) });

  const sessionMeta = (session: QueueSession, isNext: boolean) => {
    const details = t("queue.details", {
      count: session.exercise_count,
      minutes: session.estimated_minutes,
    });
    if (session.state === "finished") return t("queue.state.finished");
    if (session.state === "skipped") return t("queue.state.skipped");
    if (session.state === "in_progress") {
      const startedAt = current.data?.started_at;
      return startedAt && isStale(startedAt, now)
        ? t("queue.state.stale", { day: formatDay(startedAt) })
        : t("queue.state.inProgress");
    }
    return isNext ? `${t("queue.state.next")} · ${details}` : details;
  };

  return (
    <Card
      component="section"
      aria-labelledby="queue-week-title"
      sx={{ p: { xs: 2, md: 3 }, borderWidth: 2, borderColor: "primary.main" }}
    >
      <Stack spacing={2}>
        <Stack
          direction="row"
          sx={{ justifyContent: "space-between", alignItems: "flex-start", gap: 2 }}
        >
          <Stack spacing={0.5}>
            <Typography
              id="queue-week-title"
              sx={{ fontFamily: FONT_DISPLAY, fontSize: 22, fontWeight: 600 }}
            >
              {t("queue.week", { week: week.week_number, total: queue.num_weeks })}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {week.is_deload ? `${t("queue.deload")} · ` : ""}
              {t("queue.rir", { rir: week.rir })} ·{" "}
              {t("queue.progress", { done: queue.sessions_done, total: queue.sessions_total })}
            </Typography>
          </Stack>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setConfirmClose(true)}
            disabled={week.sessions.some((s) => s.state === "in_progress")}
          >
            {t("queue.closeWeek")}
          </Button>
        </Stack>

        <LinearProgress
          variant="determinate"
          value={(100 * queue.sessions_done) / Math.max(1, queue.sessions_total)}
          aria-label={t("queue.progressLabel")}
          sx={{ height: 6, borderRadius: 3 }}
        />

        <Stack divider={<Box sx={{ borderTop: 1, borderColor: "divider" }} />}>
          {week.sessions.map((session) => {
            const isNext = session.id === queue.next_session_id;
            const canStart = session.state === "pending" && !isNext && !inProgressId;
            return (
              <Stack
                key={session.id}
                direction="row"
                spacing={1.5}
                sx={{ alignItems: "center", py: 1.25 }}
              >
                <StateDot session={session} isNext={isNext} />
                <Stack sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }} noWrap>
                    {session.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {sessionMeta(session, isNext)}
                  </Typography>
                </Stack>
                {canStart && (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => startSession(session.id)}
                    disabled={start.isPending}
                  >
                    {t("queue.start")}
                  </Button>
                )}
              </Stack>
            );
          })}
        </Stack>

        {inProgressId ? (
          <Button
            variant="contained"
            size="large"
            onClick={() => navigate(`/workout/${inProgressId}`)}
          >
            {t("queue.resume")}
          </Button>
        ) : (
          next && (
            <Button
              variant="contained"
              size="large"
              onClick={() => startSession(next.id)}
              loading={start.isPending}
            >
              {t("queue.startNext", { name: next.name })}
            </Button>
          )
        )}
      </Stack>

      <ConfirmDialog
        open={confirmClose}
        title={t("queue.closeWeekTitle", { week: week.week_number })}
        description={t("queue.closeWeekBody")}
        confirmLabel={t("queue.closeWeek")}
        cancelLabel={t("actions.cancel")}
        loading={closeWeek.isPending}
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => closeWeek.mutate(undefined, { onSettled: () => setConfirmClose(false) })}
      />
    </Card>
  );
}
