import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import { PageHeader } from "@/components/PageHeader";
import { WorkoutHistory } from "@/features/workout/components/WorkoutHistory";
import { useNow } from "@/features/workout/hooks";
import { useLanguage } from "@/i18n";
import { NextWorkoutCard } from "../components/NextWorkoutCard";
import { ProgressCard } from "../components/ProgressCard";
import { WeekStats } from "../components/WeekStats";

const EVENING_FROM = 18;

/** Start: what to do now, how the last weeks went, and what went up. */
export function StartPage() {
  const { t } = useTranslation("home");
  const language = useLanguage();
  const now = new Date(useNow(60_000));

  return (
    <>
      <PageHeader
        title={now.getHours() < EVENING_FROM ? t("greeting.day") : t("greeting.evening")}
        subtitle={now.toLocaleDateString(language, {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
      />
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 3fr) minmax(0, 2fr)" },
          gridTemplateAreas: {
            xs: `"next" "week" "progress" "last"`,
            lg: `"next week" "progress last"`,
          },
          gap: 3,
          alignItems: "start",
        }}
      >
        <Box sx={{ gridArea: "next", minWidth: 0 }}>
          <NextWorkoutCard />
        </Box>
        <Box sx={{ gridArea: "week", minWidth: 0 }}>
          <WeekStats />
        </Box>
        <Box sx={{ gridArea: "progress", minWidth: 0 }}>
          <ProgressCard />
        </Box>
        <Stack
          component="section"
          spacing={1.5}
          aria-labelledby="last-title"
          sx={{ gridArea: "last", minWidth: 0 }}
        >
          <Typography id="last-title" variant="overline" color="text.secondary" component="h2">
            {t("last.title")}
          </Typography>
          <WorkoutHistory limit={2} />
        </Stack>
      </Box>
    </>
  );
}
