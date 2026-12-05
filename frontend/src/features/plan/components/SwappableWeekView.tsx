import { useState } from "react";

import type { ExerciseDetail } from "@/features/catalog/types";
import type {
  PlanAssumptions,
  PlanDetail,
  PlanSession,
  PlanWeek,
  PrescribedExercise,
} from "../types";
import { PlanSwapDialog } from "./PlanSwapDialog";
import { WeekView } from "./WeekView";

type SwappableWeekViewProps = {
  plan: PlanDetail;
  week: PlanWeek;
  details: ReadonlyMap<number, ExerciseDetail>;
  minutes?: number[];
  assumptions?: PlanAssumptions;
};

/**
 * A read-only week that, once the plan has workouts, still lets exercises be swapped:
 * the weeks can no longer be rebuilt, but a swap only replaces entries in place.
 */
export function SwappableWeekView({
  plan,
  week,
  details,
  minutes,
  assumptions,
}: SwappableWeekViewProps) {
  const [swapping, setSwapping] = useState<{
    session: PlanSession;
    entry: PrescribedExercise;
  } | null>(null);
  const swappable = plan.has_workouts && plan.status !== "archived";

  return (
    <>
      <WeekView
        week={week}
        details={details}
        minutes={minutes}
        assumptions={assumptions}
        doneSessionIds={new Set(plan.done_session_ids)}
        onSwap={swappable ? (session, entry) => setSwapping({ session, entry }) : undefined}
      />
      {swapping && (
        <PlanSwapDialog
          planId={plan.id}
          session={swapping.session}
          entry={swapping.entry}
          details={details}
          onClose={() => setSwapping(null)}
        />
      )}
    </>
  );
}
