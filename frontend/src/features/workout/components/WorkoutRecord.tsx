import { Alert, Card, Chip, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { useExerciseDetails } from "@/features/plan/useExerciseDetails";
import { useLocalizedName } from "@/i18n/useLocalized";
import { FONT_MONO } from "@/styles/theme";
import { minutesBetween, useFormatDay, useFormatWeight } from "../format";
import { isBodyweight } from "../sets";
import type { WorkoutDetail } from "../types";
import { WorkoutHeader } from "./WorkoutHeader";

/** A workout that is over - what was logged, read-only. */
export function WorkoutRecord({ workout }: { workout: WorkoutDetail }) {
  const { t } = useTranslation("workout");
  const navigate = useNavigate();
  const formatDay = useFormatDay();
  const formatWeight = useFormatWeight();
  const localizedName = useLocalizedName();
  const { details } = useExerciseDetails(workout.exercises.map((e) => e.exercise_id));

  const meta = [
    workout.week_number && t("live.week", { week: workout.week_number }),
    formatDay(workout.started_at),
    workout.finished_at &&
      t("history.minutes", { count: minutesBetween(workout.started_at, workout.finished_at) }),
    workout.session_rpe && t("history.rpe", { rpe: workout.session_rpe }),
  ].filter(Boolean);

  return (
    <>
      <WorkoutHeader
        title={workout.session_name}
        meta={meta.join(" · ")}
        onBack={() => navigate("/workout")}
        action={
          workout.status === "abandoned" && (
            <Chip size="small" color="warning" label={t("record.abandoned")} />
          )
        }
      />
      <Stack spacing={1.5} sx={{ pb: 4 }}>
        {workout.notes && (
          <Alert severity="info" icon={false}>
            {workout.notes}
          </Alert>
        )}
        {workout.exercises.map((exercise) => {
          const detail = details.get(exercise.exercise_id);
          return (
            <Card key={exercise.id} component="section" sx={{ p: { xs: 1.5, sm: 2.5 } }}>
              <Typography component="h2" sx={{ fontWeight: 600, mb: 1 }}>
                {detail ? localizedName(detail) : <Skeleton width={180} />}
              </Typography>
              {exercise.sets.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {t("record.notDone")}
                </Typography>
              ) : (
                <Stack component="ol" spacing={0.5} sx={{ m: 0, p: 0, listStyle: "none" }}>
                  {exercise.sets.map((set) => (
                    <Stack
                      component="li"
                      key={set.set_number}
                      direction="row"
                      spacing={1.5}
                      sx={{ fontFamily: FONT_MONO, fontSize: 14 }}
                    >
                      <Typography
                        component="span"
                        sx={{ font: "inherit", color: "text.secondary", width: 20 }}
                      >
                        {set.set_number}
                      </Typography>
                      <Typography component="span" sx={{ font: "inherit", fontWeight: 600 }}>
                        {t(isBodyweight(exercise) ? "record.setAdded" : "record.set", {
                          weight: formatWeight(set.weight_kg),
                          reps: set.reps,
                        })}
                      </Typography>
                      {set.rir !== null && (
                        <Typography
                          component="span"
                          sx={{ font: "inherit", color: "text.secondary" }}
                        >
                          RIR {set.rir >= 4 ? "4+" : set.rir}
                        </Typography>
                      )}
                    </Stack>
                  ))}
                </Stack>
              )}
            </Card>
          );
        })}
      </Stack>
    </>
  );
}
