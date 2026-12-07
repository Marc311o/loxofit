import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import type { WorkoutFinish } from "../types";

const RPE_SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const NOTES_MAX = 500;

type FinishDialogProps = {
  setsDone: number;
  setsTotal: number;
  minutes: number;
  stale: boolean;
  finishing: boolean;
  abandoning: boolean;
  onFinish: (data: WorkoutFinish) => void;
  onAbandon: () => void;
  onClose: () => void;
};

/** A bottom sheet on a phone, a dialog on a desktop. Session RPE and notes are optional. */
export function FinishDialog({
  setsDone,
  setsTotal,
  minutes,
  stale,
  finishing,
  abandoning,
  onFinish,
  onAbandon,
  onClose,
}: FinishDialogProps) {
  const { t } = useTranslation("workout");
  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const missing = Math.max(0, setsTotal - setsDone);

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="finish-title"
      sx={{ "& .MuiDialog-container": { alignItems: { xs: "flex-end", sm: "center" } } }}
      slotProps={{
        paper: {
          sx: {
            m: { xs: 0, sm: 4 },
            width: { xs: "100%", sm: undefined },
            maxWidth: { xs: "100%", sm: 444 },
            borderRadius: { xs: "20px 20px 0 0", sm: 3 },
            pb: { xs: "env(safe-area-inset-bottom)", sm: 0 },
          },
        },
      }}
    >
      <DialogContent sx={{ p: 3 }}>
        <Stack spacing={2.5}>
          <Stack spacing={0.5}>
            <Typography id="finish-title" variant="h2" component="h2" sx={{ fontSize: 24 }}>
              {t("finish.title")}
            </Typography>
            <Typography color="text.secondary">
              {stale
                ? t("finish.summarySets", { done: setsDone, total: setsTotal })
                : t("finish.summary", { done: setsDone, total: setsTotal, minutes })}
            </Typography>
          </Stack>

          {stale && setsDone > 0 && <Alert severity="info">{t("finish.stale")}</Alert>}
          {setsDone === 0 ? (
            <Alert severity="info">{t("finish.empty")}</Alert>
          ) : (
            missing > 0 && (
              <Alert severity="warning">{t("finish.missing", { count: missing })}</Alert>
            )
          )}

          <Stack spacing={1}>
            <Stack spacing={0.25}>
              <Typography id="rpe-label" sx={{ fontWeight: 600 }}>
                {t("finish.rpeQuestion")}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t("finish.rpeScale")}
              </Typography>
            </Stack>
            <ToggleButtonGroup
              exclusive
              value={rpe}
              onChange={(_, next: number | null) => setRpe(next)}
              aria-labelledby="rpe-label"
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(10, 1fr)",
                gap: 0.5,
                "& .MuiToggleButtonGroup-grouped": {
                  m: 0,
                  border: 1,
                  borderColor: "divider",
                  borderRadius: "8px !important",
                },
              }}
            >
              {RPE_SCALE.map((value) => (
                <ToggleButton
                  key={value}
                  value={value}
                  sx={{
                    px: 0,
                    height: 40,
                    fontWeight: 600,
                    "&.Mui-selected, &.Mui-selected:hover": {
                      bgcolor: "primary.main",
                      color: "common.white",
                    },
                  }}
                >
                  {value}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>

          <TextField
            label={t("finish.notes")}
            value={notes}
            onChange={(event) => setNotes(event.target.value.slice(0, NOTES_MAX))}
            multiline
            minRows={2}
            maxRows={6}
            fullWidth
          />

          <Button
            variant="contained"
            size="large"
            disabled={setsDone === 0}
            loading={finishing}
            onClick={() => onFinish({ session_rpe: rpe, notes: notes.trim() || null })}
          >
            {t("finish.confirm")}
          </Button>
          <Box sx={{ display: "flex", justifyContent: "space-between" }}>
            <Button color="error" onClick={() => setConfirmAbandon(true)}>
              {t("finish.abandon")}
            </Button>
            <Button color="inherit" onClick={onClose} sx={{ color: "text.secondary" }}>
              {t("finish.back")}
            </Button>
          </Box>
        </Stack>
      </DialogContent>

      <ConfirmDialog
        open={confirmAbandon}
        title={t("finish.abandonTitle")}
        description={t("finish.abandonBody")}
        confirmLabel={t("finish.abandon")}
        cancelLabel={t("actions.cancel")}
        destructive
        loading={abandoning}
        onCancel={() => setConfirmAbandon(false)}
        onConfirm={onAbandon}
      />
    </Dialog>
  );
}
