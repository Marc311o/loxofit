import { Box, Card, Skeleton, Stack, Tooltip, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import { useTrainingSummary } from "@/features/workout/api";
import type { TrainingWeek } from "@/features/workout/types";
import { useLanguage } from "@/i18n";
import { FONT_DISPLAY, FONT_MONO } from "@/styles/theme";

const CHART_HEIGHT = 88;

function Stat({ label, value, previous }: { label: string; value: number; previous: number }) {
  const { t } = useTranslation("home");
  const delta = value - previous;
  return (
    <Stack spacing={0.25} sx={{ flex: 1, minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography sx={{ fontFamily: FONT_DISPLAY, fontSize: 34, fontWeight: 600, lineHeight: 1.1 }}>
        {value}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {delta === 0
          ? t("week.sameAsLast")
          : t("week.vsLast", { delta: `${delta > 0 ? "+" : "−"}${Math.abs(delta)}` })}
      </Typography>
    </Stack>
  );
}

/**
 * Working sets per week - one series, so no legend: the heading names it. The
 * current week is the only bar in full color and the only one with its value on it;
 * every bar tells its numbers on hover or focus.
 */
function SetsChart({ weeks }: { weeks: TrainingWeek[] }) {
  const { t } = useTranslation("home");
  const language = useLanguage();
  const max = Math.max(1, ...weeks.map((w) => w.sets));
  const day = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(language, { day: "numeric", month: "short" });

  return (
    <Stack spacing={0.75}>
      <Typography variant="body2" color="text.secondary" id="sets-chart-title">
        {t("week.chartTitle", { count: weeks.length })}
      </Typography>
      <Box
        role="list"
        aria-labelledby="sets-chart-title"
        sx={{
          display: "grid",
          gridTemplateColumns: `repeat(${weeks.length}, 1fr)`,
          gap: 1,
          alignItems: "end",
          height: CHART_HEIGHT + 18,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        {weeks.map((week, index) => {
          const current = index === weeks.length - 1;
          const label = t("week.barLabel", {
            day: day(week.week_start),
            sets: week.sets,
            count: week.workouts,
          });
          return (
            <Tooltip key={week.week_start} title={label} placement="top" arrow>
              <Stack
                role="listitem"
                tabIndex={0}
                aria-label={label}
                sx={{
                  alignItems: "center",
                  justifyContent: "flex-end",
                  height: "100%",
                  outline: "none",
                  borderRadius: 1,
                  "&:focus-visible": {
                    boxShadow: (theme) => `0 0 0 2px ${theme.palette.primary.main}`,
                  },
                }}
              >
                {current && week.sets > 0 && (
                  <Typography
                    sx={{ fontFamily: FONT_MONO, fontSize: 12, fontWeight: 600, mb: 0.25 }}
                  >
                    {week.sets}
                  </Typography>
                )}
                <Box
                  sx={{
                    width: "100%",
                    maxWidth: 36,
                    height: week.sets > 0 ? Math.max(4, (week.sets / max) * CHART_HEIGHT) : 2,
                    borderRadius: week.sets > 0 ? "4px 4px 0 0" : 0,
                    bgcolor: current ? "primary.main" : "primary.light",
                  }}
                />
              </Stack>
            </Tooltip>
          );
        })}
      </Box>
      <Box
        aria-hidden
        sx={{
          display: "grid",
          gridTemplateColumns: `repeat(${weeks.length}, 1fr)`,
          gap: 1,
          textAlign: "center",
        }}
      >
        {weeks.map((week, index) => (
          <Typography
            key={week.week_start}
            sx={{
              fontFamily: FONT_MONO,
              fontSize: 11,
              color: index === weeks.length - 1 ? "text.primary" : "text.secondary",
            }}
          >
            {index === weeks.length - 1 ? t("week.now") : day(week.week_start)}
          </Typography>
        ))}
      </Box>
    </Stack>
  );
}

/** This week against the last one, and the last weeks' sets. */
export function WeekStats() {
  const { t } = useTranslation("home");
  const summary = useTrainingSummary();

  return (
    <Card component="section" aria-labelledby="week-title" sx={{ p: { xs: 2.5, md: 3 } }}>
      <Stack spacing={2.5}>
        <Typography id="week-title" variant="overline" color="text.secondary" component="h2">
          {t("week.title")}
        </Typography>
        {summary.isPending ? (
          <Skeleton variant="rounded" height={200} aria-busy="true" />
        ) : summary.isError ? (
          <Typography variant="body2" color="text.secondary">
            {t("week.loadError")}
          </Typography>
        ) : (
          <>
            {(() => {
              const [previous, current] = summary.data.weeks.slice(-2);
              return (
                <Stack direction="row" spacing={2}>
                  <Stat
                    label={t("week.workouts")}
                    value={current.workouts}
                    previous={previous.workouts}
                  />
                  <Stat label={t("week.sets")} value={current.sets} previous={previous.sets} />
                </Stack>
              );
            })()}
            <SetsChart weeks={summary.data.weeks} />
          </>
        )}
      </Stack>
    </Card>
  );
}
