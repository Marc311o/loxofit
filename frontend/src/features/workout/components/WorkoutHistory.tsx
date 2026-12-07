import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";
import { Card, CardActionArea, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router";

import { FONT_MONO } from "@/styles/theme";
import { useWorkoutHistory } from "../api";
import { minutesBetween, useFormatDay } from "../format";

/** The latest finished workouts. */
export function WorkoutHistory({ limit }: { limit?: number }) {
  const { t } = useTranslation("workout");
  const formatDay = useFormatDay();
  const history = useWorkoutHistory();

  if (history.isPending) {
    return (
      <Stack spacing={1.25} aria-busy="true">
        {Array.from({ length: limit ?? 3 }, (_, index) => (
          <Skeleton key={index} variant="rounded" height={68} sx={{ borderRadius: 2 }} />
        ))}
      </Stack>
    );
  }
  if (history.isError || history.data.items.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        {history.isError ? t("history.loadError") : t("history.empty")}
      </Typography>
    );
  }

  return (
    <Stack spacing={1.25}>
      {history.data.items.slice(0, limit).map((workout) => {
        const meta = [
          formatDay(workout.started_at),
          workout.finished_at &&
            t("history.minutes", {
              count: minutesBetween(workout.started_at, workout.finished_at),
            }),
          workout.session_rpe && t("history.rpe", { rpe: workout.session_rpe }),
        ].filter(Boolean);
        return (
          <Card key={workout.id}>
            <CardActionArea
              component={RouterLink}
              to={`/workout/${workout.id}`}
              sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 2 }}
            >
              <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 600 }} noWrap>
                  {workout.session_name}
                </Typography>
                <Typography sx={{ fontFamily: FONT_MONO, fontSize: 11, color: "text.secondary" }}>
                  {meta.join(" · ")}
                </Typography>
              </Stack>
              <ChevronRightRounded sx={{ color: "text.secondary" }} aria-hidden />
            </CardActionArea>
          </Card>
        );
      })}
    </Stack>
  );
}
