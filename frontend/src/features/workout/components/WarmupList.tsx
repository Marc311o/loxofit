import { Checkbox, FormControlLabel, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

import { useFormatWeight } from "../format";
import type { WarmupSet } from "../types";

type WarmupListProps = {
  sets: WarmupSet[];
  ticked: ReadonlySet<number>;
  onTick: (index: number) => void;
};

/** The engine's ramp-up sets - advice only: ticks stay on this screen, nothing is logged. */
export function WarmupList({ sets, ticked, onTick }: WarmupListProps) {
  const { t } = useTranslation("workout");
  const formatWeight = useFormatWeight();

  return (
    <Stack
      sx={{ bgcolor: "background.default", borderRadius: 1.5, px: 1.5, py: 1 }}
      aria-label={t("warmup.title")}
      role="group"
    >
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
        {t("warmup.hint")}
      </Typography>
      {sets.map((set, index) => (
        <FormControlLabel
          key={set.percent}
          control={
            <Checkbox size="small" checked={ticked.has(index)} onChange={() => onTick(index)} />
          }
          label={
            set.weight_kg
              ? t("warmup.setWithLoad", {
                  weight: formatWeight(set.weight_kg),
                  reps: set.reps,
                  percent: set.percent,
                })
              : t("warmup.set", { reps: set.reps, percent: set.percent })
          }
          sx={{
            m: 0,
            "& .MuiFormControlLabel-label": {
              textDecoration: ticked.has(index) ? "line-through" : undefined,
              color: ticked.has(index) ? "text.secondary" : undefined,
            },
          }}
        />
      ))}
    </Stack>
  );
}
