import { useState, type KeyboardEvent } from "react";
import CheckRounded from "@mui/icons-material/CheckRounded";
import {
  Box,
  ButtonBase,
  IconButton,
  InputBase,
  Menu,
  MenuItem,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  type SxProps,
  type Theme,
} from "@mui/material";
import { useTranslation } from "react-i18next";

import { FONT_MONO } from "@/styles/theme";
import { parseWeight, useFormatWeight } from "../format";
import { proposal, RIR_OPTIONS } from "../sets";
import { RIR_BUTTON_WIDTH, SET_GRID } from "./setGrid";
import type { LoggedExercise, LoggedSet, SetWrite } from "../types";

const FIELD = {
  height: 40,
  borderRadius: "10px",
  border: 1,
  borderColor: "divider",
  bgcolor: "background.paper",
  fontWeight: 600,
  fontSize: 16, // below 16 px iOS zooms in on focus
  "& input": { textAlign: "center", p: 0 },
  "&.Mui-focused": { borderColor: "primary.main", boxShadow: 1 },
  "& input::placeholder": { color: "text.secondary", opacity: 0.7 },
} satisfies SxProps<Theme>;

const SAVED_FIELD = {
  bgcolor: "primary.light",
  borderColor: "primary.light",
} satisfies SxProps<Theme>;

type SetRowProps = {
  exercise: LoggedExercise;
  setNumber: number;
  saved: LoggedSet | undefined;
  saving: boolean;
  onSave: (set: SetWrite) => void;
  onDelete: () => void;
  /** An added row that is still empty - it can go away again. */
  onRemoveRow?: () => void;
};

/**
 * One set: an empty row proposes the load and reps as placeholders, so a tap on
 * the tick logs exactly what was planned. A logged row stays editable - changing
 * a value turns the tick back on, and the save corrects the set (PUT is idempotent).
 */
export function SetRow({
  exercise,
  setNumber,
  saved,
  saving,
  onSave,
  onDelete,
  onRemoveRow,
}: SetRowProps) {
  const { t } = useTranslation("workout");
  const formatWeight = useFormatWeight();
  const [weight, setWeight] = useState(saved ? formatWeight(saved.weight_kg) : "");
  const [reps, setReps] = useState(saved ? String(saved.reps) : "");
  const [rir, setRir] = useState<number | null>(saved?.rir ?? null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const proposed = proposal(exercise, setNumber);
  const weightValue = weight ? parseWeight(weight) : proposed.weight;
  const repsValue = reps ? (/^\d{1,3}$/.test(reps) ? Number(reps) : null) : proposed.reps;
  const valid = weightValue !== null && repsValue !== null && repsValue <= 100;
  const changed =
    !saved ||
    Number(saved.weight_kg) !== Number(weightValue) ||
    saved.reps !== repsValue ||
    saved.rir !== rir;

  const save = () => {
    if (weightValue === null || repsValue === null || !valid || !changed || saving) return;
    onSave({ weight_kg: weightValue, reps: repsValue, rir });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") save();
  };

  const label = t("set.number", { number: setNumber });
  const canMenu = saved !== undefined || onRemoveRow !== undefined;

  return (
    <Box role="group" aria-label={label} sx={{ ...SET_GRID, py: 0.5 }}>
      {canMenu ? (
        <ButtonBase
          onClick={(event) => setMenuAnchor(event.currentTarget)}
          aria-label={t("set.options", { number: setNumber })}
          aria-haspopup="menu"
          sx={{ height: 40, borderRadius: 1, fontFamily: FONT_MONO, fontWeight: 600 }}
        >
          {setNumber}
        </ButtonBase>
      ) : (
        <Typography sx={{ fontFamily: FONT_MONO, fontWeight: 600, textAlign: "center" }}>
          {setNumber}
        </Typography>
      )}

      <InputBase
        value={weight}
        onChange={(event) => setWeight(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={proposed.weight !== null ? formatWeight(proposed.weight) : "–"}
        error={weight !== "" && parseWeight(weight) === null}
        inputProps={{
          inputMode: "decimal",
          "aria-label": t("set.weightLabel", { number: setNumber }),
          enterKeyHint: "done",
        }}
        sx={[
          FIELD,
          saved !== undefined && !changed && SAVED_FIELD,
          (theme) => ({
            "&.Mui-error": { borderColor: theme.palette.error.main },
          }),
        ]}
      />
      <InputBase
        value={reps}
        onChange={(event) => setReps(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={String(proposed.reps)}
        error={reps !== "" && repsValue === null}
        inputProps={{
          inputMode: "numeric",
          "aria-label": t("set.repsLabel", { number: setNumber }),
          enterKeyHint: "done",
        }}
        sx={[FIELD, saved !== undefined && !changed && SAVED_FIELD]}
      />

      <ToggleButtonGroup
        exclusive
        size="small"
        value={rir}
        onChange={(_, next: number | null) => setRir(next)}
        aria-label={t("set.rirLabel", { number: setNumber })}
        sx={{ "& .MuiToggleButtonGroup-grouped": { m: 0 } }}
      >
        {RIR_OPTIONS.map((option) => (
          <ToggleButton
            key={option}
            value={option}
            aria-label={option === 4 ? t("set.rirFourPlus") : `RIR ${option}`}
            sx={{
              width: RIR_BUTTON_WIDTH,
              height: 40,
              px: 0,
              fontSize: 13,
              fontWeight: 600,
              // the week's target, as a hint while nothing is picked
              color: rir === null && option === exercise.target_rir ? "primary.main" : undefined,
              "&.Mui-selected, &.Mui-selected:hover": {
                bgcolor: "primary.main",
                color: "common.white",
              },
            }}
          >
            {option === 4 ? "4+" : option}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <IconButton
        onClick={save}
        disabled={!valid || saving || !changed}
        aria-label={
          saved && !changed
            ? t("set.saved", { number: setNumber })
            : t("set.save", { number: setNumber })
        }
        sx={[
          { width: 40, height: 40, borderRadius: "10px", border: 1, borderColor: "divider" },
          valid && changed && { borderColor: "primary.main", color: "primary.main" },
          saved !== undefined &&
            !changed && {
              "&.Mui-disabled": { bgcolor: "primary.main", color: "common.white" },
              borderColor: "primary.main",
            },
        ]}
      >
        <CheckRounded />
      </IconButton>

      <Menu anchorEl={menuAnchor} open={menuAnchor !== null} onClose={() => setMenuAnchor(null)}>
        {saved ? (
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              onDelete();
            }}
            sx={{ color: "error.main" }}
          >
            {t("set.delete")}
          </MenuItem>
        ) : (
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              onRemoveRow?.();
            }}
          >
            {t("set.removeRow")}
          </MenuItem>
        )}
      </Menu>
    </Box>
  );
}
