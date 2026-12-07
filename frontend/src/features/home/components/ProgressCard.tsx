import TrendingUpRounded from "@mui/icons-material/TrendingUpRounded";
import { Box, Card, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import { useExerciseDetails } from "@/features/plan/useExerciseDetails";
import { useTrainingSummary } from "@/features/workout/api";
import { useFormatDay, useFormatWeight } from "@/features/workout/format";
import { useFormatNumber, useLocalizedName } from "@/i18n/useLocalized";
import { FONT_MONO } from "@/styles/theme";

/** Exercises whose e1RM - the engine's estimate of a one-rep max - went up lately. */
export function ProgressCard() {
  const { t } = useTranslation("home");
  const summary = useTrainingSummary();
  const progress = summary.data?.progress ?? [];
  const { details } = useExerciseDetails(progress.map((p) => p.exercise_id));
  const localizedName = useLocalizedName();
  const formatWeight = useFormatWeight();
  const formatNumber = useFormatNumber();
  const formatDay = useFormatDay();

  return (
    <Card component="section" aria-labelledby="progress-title" sx={{ p: { xs: 2.5, md: 3 } }}>
      <Stack spacing={1.5}>
        <Stack spacing={0.25}>
          <Typography id="progress-title" variant="overline" color="text.secondary" component="h2">
            {t("progress.title")}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t("progress.hint")}
          </Typography>
        </Stack>

        {summary.isPending ? (
          <Skeleton variant="rounded" height={120} aria-busy="true" />
        ) : progress.length === 0 ? (
          <Typography variant="body2" sx={{ py: 1 }}>
            {t("progress.empty")}
          </Typography>
        ) : (
          <Stack component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
            {progress.map((item, index) => {
              const detail = details.get(item.exercise_id);
              const before = Number(item.previous_e1rm_kg);
              const after = Number(item.e1rm_kg);
              const percent = (100 * (after - before)) / before;
              return (
                <Stack
                  component="li"
                  key={item.exercise_id}
                  direction="row"
                  spacing={1.5}
                  sx={{
                    alignItems: "center",
                    py: 1.25,
                    borderTop: index === 0 ? 0 : 1,
                    borderColor: "divider",
                  }}
                >
                  <Stack sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 600 }} noWrap>
                      {detail ? localizedName(detail) : <Skeleton width={160} />}
                    </Typography>
                    <Typography
                      sx={{ fontFamily: FONT_MONO, fontSize: 12, color: "text.secondary" }}
                    >
                      {t("progress.change", {
                        before: formatWeight(item.previous_e1rm_kg),
                        after: formatWeight(item.e1rm_kg),
                      })}{" "}
                      · {formatDay(item.changed_at)}
                    </Typography>
                  </Stack>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 0.5,
                      color: "primary.main",
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    <TrendingUpRounded fontSize="small" aria-hidden />
                    <span>+{formatNumber(percent, 1)}%</span>
                  </Box>
                </Stack>
              );
            })}
          </Stack>
        )}
      </Stack>
    </Card>
  );
}
