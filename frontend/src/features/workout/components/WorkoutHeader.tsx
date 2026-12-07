import type { ReactNode } from "react";
import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import { Box, IconButton, LinearProgress, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import { FONT_DISPLAY } from "@/styles/theme";

type WorkoutHeaderProps = {
  title: string;
  meta: string;
  onBack: () => void;
  action?: ReactNode;
  progress?: { done: number; total: number };
};

/** Sticky top of the workout screen: back to the tab, the session, and the main action. */
export function WorkoutHeader({ title, meta, onBack, action, progress }: WorkoutHeaderProps) {
  const { t } = useTranslation("workout");

  return (
    <Box
      component="header"
      sx={{
        position: "sticky",
        top: 0,
        zIndex: "appBar",
        bgcolor: "background.default",
        pt: "calc(12px + env(safe-area-inset-top))",
        pb: 1.5,
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
        <IconButton
          onClick={onBack}
          aria-label={t("live.back")}
          sx={{ border: 1, borderColor: "divider", bgcolor: "background.paper" }}
        >
          <KeyboardArrowDownRounded />
        </IconButton>
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            component="h1"
            noWrap
            sx={{ fontFamily: FONT_DISPLAY, fontSize: 22, fontWeight: 600, lineHeight: 1.2 }}
          >
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {meta}
          </Typography>
        </Stack>
        {action}
      </Stack>
      {progress && (
        <Stack spacing={0.5} sx={{ mt: 1.5 }}>
          <LinearProgress
            variant="determinate"
            value={Math.min(100, (100 * progress.done) / Math.max(1, progress.total))}
            aria-label={t("live.progressLabel")}
            sx={{ height: 6, borderRadius: 3 }}
          />
          <Typography variant="body2" color="text.secondary">
            {t("live.progress", { done: progress.done, total: progress.total })}
          </Typography>
        </Stack>
      )}
    </Box>
  );
}
