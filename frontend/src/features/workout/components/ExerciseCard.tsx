import { useState } from "react";
import AddRounded from "@mui/icons-material/AddRounded";
import CheckRounded from "@mui/icons-material/CheckRounded";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import SwapHorizRounded from "@mui/icons-material/SwapHorizRounded";
import {
  Box,
  Button,
  ButtonBase,
  Card,
  Collapse,
  IconButton,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";

import type { ExerciseDetail } from "@/features/catalog/types";
import { useLocalizedName } from "@/i18n/useLocalized";
import { FONT_MONO } from "@/styles/theme";
import { useDeleteSet, useSaveSet } from "../api";
import { formatClock, useFormatWeight } from "../format";
import { isBodyweight, isDone, MAX_SETS, rowCount, setAt } from "../sets";
import type { LoggedExercise, WorkoutDetail } from "../types";
import { SetRow } from "./SetRow";
import { SET_GRID } from "./setGrid";
import { WarmupList } from "./WarmupList";

type ExerciseCardProps = {
  workoutId: string;
  exercise: LoggedExercise;
  detail: ExerciseDetail | undefined;
  expanded: boolean;
  onToggle: () => void;
  warmupTicks: ReadonlySet<number>;
  onWarmupTick: (index: number) => void;
  /** After a new set (not a correction) - the page starts the rest. */
  onSetLogged: (workout: WorkoutDetail) => void;
  onSwap: () => void;
  onInfo: () => void;
};

/** One exercise of a workout in progress: collapsed to a line, or open with its sets. */
export function ExerciseCard({
  workoutId,
  exercise,
  detail,
  expanded,
  onToggle,
  warmupTicks,
  onWarmupTick,
  onSetLogged,
  onSwap,
  onInfo,
}: ExerciseCardProps) {
  const { t } = useTranslation("workout");
  const localizedName = useLocalizedName();
  const formatWeight = useFormatWeight();
  const saveSet = useSaveSet(workoutId);
  const deleteSet = useDeleteSet(workoutId);
  const [added, setAdded] = useState(0);
  const [showWarmup, setShowWarmup] = useState(false);

  const done = isDone(exercise);
  const bodyweight = isBodyweight(exercise);
  const rows = rowCount(exercise, added);
  const name = detail ? localizedName(detail) : null;
  const suggestion = exercise.suggested_weight_kg && formatWeight(exercise.suggested_weight_kg);
  const pendingRow =
    saveSet.isPending && saveSet.variables.loggedId === exercise.id
      ? saveSet.variables.setNumber
      : null;

  const meta = [
    t("exercise.target", {
      sets: exercise.target_sets,
      min: exercise.target_rep_min,
      max: exercise.target_rep_max,
    }),
    `RIR ${exercise.target_rir}`,
    exercise.rest_seconds && t("exercise.rest", { time: formatClock(exercise.rest_seconds) }),
  ].filter(Boolean);
  // the engine's load: added to the body for a bodyweight exercise
  const suggestionText = suggestion
    ? t(bodyweight ? "exercise.suggestionAdded" : "exercise.suggestion", { weight: suggestion })
    : t(bodyweight ? "exercise.firstTimeBodyweight" : "exercise.firstTime");

  const titleId = `exercise-${exercise.id}`;
  return (
    <Card
      component="section"
      aria-labelledby={titleId}
      sx={[
        { transition: "border-color 150ms" },
        expanded && { borderWidth: 2, borderColor: "primary.main" },
      ]}
    >
      <ButtonBase
        onClick={onToggle}
        aria-expanded={expanded}
        sx={{
          width: "100%",
          justifyContent: "flex-start",
          textAlign: "left",
          gap: 1.5,
          px: { xs: 1.5, sm: 2.5 },
          pt: { xs: 1.5, sm: 2 },
          pb: expanded ? 1 : { xs: 1.5, sm: 2 },
        }}
      >
        {!expanded && (
          <Box
            sx={{
              width: 26,
              height: 26,
              borderRadius: "50%",
              flexShrink: 0,
              display: "grid",
              placeItems: "center",
              border: done ? 0 : 1.5,
              borderColor: "divider",
              bgcolor: done ? "primary.light" : undefined,
              color: "primary.main",
            }}
          >
            {done && <CheckRounded sx={{ fontSize: 16 }} />}
          </Box>
        )}
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            id={titleId}
            component="h2"
            sx={{ fontWeight: 600, fontSize: expanded ? 18 : 16 }}
            noWrap={!expanded}
          >
            {name ?? <Skeleton width={180} />}
          </Typography>
          {expanded && (
            <Typography variant="body2" color="text.secondary">
              {meta.join(" · ")} ·{" "}
              <Box
                component="span"
                sx={suggestion ? { color: "primary.main", fontWeight: 600 } : undefined}
              >
                {suggestionText}
              </Box>
            </Typography>
          )}
        </Stack>
        {!expanded && (
          <Typography sx={{ fontFamily: FONT_MONO, fontSize: 13, color: "text.secondary" }}>
            {suggestion && !done ? `${bodyweight ? "+" : ""}${suggestion} kg · ` : ""}
            {exercise.sets.length}/{exercise.target_sets}
          </Typography>
        )}
      </ButtonBase>

      <Collapse in={expanded} unmountOnExit>
        <Stack spacing={1.5} sx={{ px: { xs: 1.5, sm: 2.5 }, pb: { xs: 1.5, sm: 2 } }}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
            {exercise.warmup_sets.length > 0 && (
              <Button
                size="small"
                color="inherit"
                onClick={() => setShowWarmup((v) => !v)}
                aria-expanded={showWarmup}
                endIcon={
                  <ExpandMoreRounded
                    sx={{
                      transform: showWarmup ? "rotate(180deg)" : undefined,
                      transition: "transform 150ms",
                    }}
                  />
                }
                sx={{ color: "text.secondary", px: 1 }}
              >
                {t("warmup.toggle", { count: exercise.warmup_sets.length })}
              </Button>
            )}
            <Box sx={{ flex: 1 }} />
            <IconButton size="small" onClick={onInfo} aria-label={t("exercise.info")}>
              <InfoOutlined fontSize="small" />
            </IconButton>
            {exercise.sets.length === 0 && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<SwapHorizRounded />}
                onClick={onSwap}
              >
                {t("exercise.swap")}
              </Button>
            )}
          </Stack>

          {showWarmup && exercise.warmup_sets.length > 0 && (
            <WarmupList sets={exercise.warmup_sets} ticked={warmupTicks} onTick={onWarmupTick} />
          )}

          <Box>
            <Box
              aria-hidden
              sx={{
                ...SET_GRID,
                color: "text.secondary",
                fontSize: 12,
                textAlign: "center",
                pb: 0.25,
              }}
            >
              <span>#</span>
              <span>{bodyweight ? "+kg" : "kg"}</span>
              <span>{t("set.reps")}</span>
              <span>RIR</span>
              <span />
            </Box>
            {Array.from({ length: rows }, (_, index) => {
              const setNumber = index + 1;
              const saved = setAt(exercise, setNumber);
              const removable =
                !saved && setNumber === rows && setNumber > exercise.target_sets && added > 0;
              return (
                <SetRow
                  key={`${setNumber}-${saved?.weight_kg}-${saved?.reps}-${saved?.rir}`}
                  exercise={exercise}
                  setNumber={setNumber}
                  saved={saved}
                  saving={pendingRow === setNumber}
                  onSave={(set) =>
                    saveSet.mutate(
                      { loggedId: exercise.id, setNumber, set },
                      {
                        onSuccess: (workout) => {
                          if (!saved) onSetLogged(workout);
                        },
                      },
                    )
                  }
                  onDelete={() => deleteSet.mutate({ loggedId: exercise.id, setNumber })}
                  onRemoveRow={removable ? () => setAdded((n) => n - 1) : undefined}
                />
              );
            })}
          </Box>

          {rows < MAX_SETS && (
            <Button
              size="small"
              startIcon={<AddRounded />}
              onClick={() => setAdded(rows + 1 - exercise.target_sets)}
              sx={{ alignSelf: "flex-start" }}
            >
              {t("set.add")}
            </Button>
          )}
        </Stack>
      </Collapse>
    </Card>
  );
}
