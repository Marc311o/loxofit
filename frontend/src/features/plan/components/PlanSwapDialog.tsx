import { useTranslation } from "react-i18next";

import type { ExerciseDetail } from "@/features/catalog/types";
import { useLocalizedName } from "@/i18n/useLocalized";
import { toast } from "@/lib/toast";
import { useReplacePlanExercise } from "../api";
import type { PlanSession, PrescribedExercise } from "../types";
import { ExercisePickerDialog } from "./ExercisePickerDialog";

type PlanSwapDialogProps = {
  planId: string;
  session: PlanSession;
  entry: PrescribedExercise;
  details: ReadonlyMap<number, ExerciseDetail>;
  onClose: () => void;
};

/** Another exercise in the entry's place in every week - the sessions done stay as trained. */
export function PlanSwapDialog({ planId, session, entry, details, onClose }: PlanSwapDialogProps) {
  const { t } = useTranslation("plans");
  const localizedName = useLocalizedName();
  const swap = useReplacePlanExercise(planId);
  const detail = details.get(entry.exercise_id);
  const group = detail?.main_group;

  return (
    <ExercisePickerDialog
      title={t("swap.title", { exercise: detail ? localizedName(detail) : "" })}
      suggestedHint={t("swap.hint", { session: session.name })}
      excludedIds={new Set(session.exercises.map((e) => e.exercise_id))}
      suggestedGroups={group ? [group] : []}
      initialGroup={group}
      onPick={(exerciseId) =>
        swap.mutate(
          { entryId: entry.id, exerciseId },
          {
            onSuccess: () => {
              toast.success(t("swap.done", { session: session.name }));
              onClose();
            },
          },
        )
      }
      onClose={onClose}
    />
  );
}
