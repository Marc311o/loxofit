import EmojiEventsRounded from "@mui/icons-material/EmojiEventsRounded";
import FitnessCenterRounded from "@mui/icons-material/FitnessCenterRounded";
import { Box, Button, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router";

import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { errorMessage } from "@/lib/api";
import { useWorkoutQueue } from "../api";
import { QueueCard } from "../components/QueueCard";
import { WorkoutHistory } from "../components/WorkoutHistory";

/** The "Workout" tab: the active plan's current week, and the latest workouts. */
export function WorkoutsPage() {
  const { t } = useTranslation(["workout", "common"]);
  const queue = useWorkoutQueue();

  let main;
  if (queue.isError) {
    main = (
      <EmptyState
        title={t("queue.loadError")}
        description={errorMessage(queue.error)}
        action={<Button onClick={() => queue.refetch()}>{t("common:actions.tryAgain")}</Button>}
      />
    );
  } else if (queue.isPending) {
    main = <Skeleton variant="rounded" height={360} sx={{ borderRadius: 2 }} aria-busy="true" />;
  } else if (queue.data === null) {
    main = (
      <EmptyState
        icon={<FitnessCenterRounded />}
        title={t("queue.noPlanTitle")}
        description={t("queue.noPlanBody")}
        action={
          <Button variant="contained" component={RouterLink} to="/plans">
            {t("queue.toPlans")}
          </Button>
        }
      />
    );
  } else if (queue.data.completed) {
    main = (
      <EmptyState
        icon={<EmojiEventsRounded />}
        title={t("queue.completedTitle")}
        description={t("queue.completedBody", { name: queue.data.plan_name })}
        action={
          <Button variant="contained" component={RouterLink} to="/plans">
            {t("queue.toPlans")}
          </Button>
        }
      />
    );
  } else {
    main = <QueueCard queue={queue.data} />;
  }

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={queue.data ? t("planName", { name: queue.data.plan_name }) : undefined}
      />
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 3fr) minmax(0, 2fr)" },
          gap: 3,
          alignItems: "start",
        }}
      >
        <Box sx={{ minWidth: 0 }}>{main}</Box>
        <Stack component="section" spacing={1.5} aria-labelledby="history-title">
          <Typography id="history-title" variant="overline" color="text.secondary" component="h2">
            {t("history.title")}
          </Typography>
          <WorkoutHistory />
        </Stack>
      </Box>
    </>
  );
}
