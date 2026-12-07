import { useEffect } from "react";
import { Box, Button, LinearProgress, Paper, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import { FONT_MONO } from "@/styles/theme";
import { formatClock } from "../format";
import { useNow } from "../hooks";

export type Rest = {
  /** Epoch ms - a timestamp, not a countdown, so a phone asleep in a pocket keeps time. */
  endsAt: number;
  seconds: number;
  /** What comes after: the logged exercise, and its set - null for its first set. */
  nextId: string;
  nextSet: number | null;
};

type RestTimerBarProps = {
  rest: Rest;
  /** "next: set 2" - worked out by the page, so a swap shows up in it at once. */
  next: string;
  onExtend: () => void;
  onDismiss: () => void;
};

const OVER_SHOWN_MS = 4000;

/** The rest after a logged set, at the bottom of the screen. Vibrates when it is over. */
export function RestTimerBar({ rest, next, onExtend, onDismiss }: RestTimerBarProps) {
  const { t } = useTranslation("workout");
  const now = useNow(250);
  const remaining = (rest.endsAt - now) / 1000;
  const over = remaining <= 0;

  useEffect(() => {
    if (!over) return;
    navigator.vibrate?.([200, 100, 200]);
    const id = window.setTimeout(onDismiss, OVER_SHOWN_MS);
    return () => window.clearTimeout(id);
  }, [over, onDismiss]);

  return (
    <Paper
      role="timer"
      aria-live={over ? "assertive" : "off"}
      elevation={6}
      sx={{
        position: "fixed",
        left: "50%",
        transform: "translateX(-50%)",
        bottom: "calc(12px + env(safe-area-inset-bottom))",
        width: "calc(100% - 24px)",
        maxWidth: 696,
        zIndex: "appBar",
        overflow: "hidden",
        // borderRadius: 2,
        bgcolor: over ? "primary.main" : "text.primary",
        color: "common.white",
        transition: "background-color 200ms",
      }}
    >
      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", px: 2, py: 1.25 }}>
        <Typography sx={{ fontFamily: FONT_MONO, fontSize: 28, fontWeight: 700, lineHeight: 1 }}>
          {formatClock(Math.ceil(Math.max(0, remaining)))}
        </Typography>
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }}>
            {over ? t("rest.over") : t("rest.title")}
          </Typography>
          <Typography
            variant="body2"
            sx={{
              opacity: 0.75,
              overflow: "hidden",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
            }}
          >
            {next}
          </Typography>
        </Stack>
        {!over && (
          <Button size="small" onClick={onExtend} sx={REST_BUTTON}>
            {t("rest.extend")}
          </Button>
        )}
        <Button size="small" onClick={onDismiss} sx={REST_BUTTON}>
          {over ? t("rest.close") : t("rest.skip")}
        </Button>
      </Stack>
      <Box sx={{ position: "absolute", insetInline: 0, bottom: 0 }}>
        <LinearProgress
          variant="determinate"
          value={over ? 100 : Math.min(100, Math.max(0, 100 * (1 - remaining / rest.seconds)))}
          sx={{
            height: 3,
            bgcolor: "transparent",
            "& .MuiLinearProgress-bar": { bgcolor: "primary.light" },
          }}
          aria-hidden
        />
      </Box>
    </Paper>
  );
}

const REST_BUTTON = {
  color: "common.white",
  border: 1,
  borderColor: "rgba(255,255,255,0.4)",
  borderRadius: 99,
  minWidth: 0,
  px: 1.25,
  whiteSpace: "nowrap",
} as const;
