import { Box, Button } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useParams } from "react-router";

import { EmptyState } from "@/components/EmptyState";
import { FullScreenLoader } from "@/components/FullScreenLoader";
import { ApiError, errorMessage } from "@/lib/api";
import { useWorkout } from "../api";
import { LiveWorkout } from "../components/LiveWorkout";
import { WorkoutRecord } from "../components/WorkoutRecord";

/**
 * Full screen, outside the app's navigation: the workout in progress, or a
 * finished one opened from the history.
 */
export function WorkoutPage() {
  const { t } = useTranslation(["workout", "common"]);
  const { workoutId = "" } = useParams();
  const workout = useWorkout(workoutId);

  if (workout.isPending) return <FullScreenLoader />;

  return (
    <Box sx={{ minHeight: "100dvh", bgcolor: "background.default", px: 2 }}>
      <Box sx={{ maxWidth: 720, mx: "auto" }}>
        {workout.isError ? (
          <Box sx={{ pt: 8 }}>
            <EmptyState
              title={
                workout.error instanceof ApiError && workout.error.status === 404
                  ? t("live.notFound")
                  : t("live.loadError")
              }
              description={errorMessage(workout.error)}
              action={
                <Button variant="contained" component={RouterLink} to="/workout">
                  {t("live.toWorkouts")}
                </Button>
              }
            />
          </Box>
        ) : workout.data.status === "in_progress" ? (
          <LiveWorkout workout={workout.data} />
        ) : (
          <WorkoutRecord workout={workout.data} />
        )}
      </Box>
    </Box>
  );
}
