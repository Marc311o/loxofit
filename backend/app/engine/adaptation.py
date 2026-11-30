"""Load adaptation: how a workout changes the e1RM, and the load suggested from it.

After a workout every exercise gets a measured e1RM (one_rm.best_e1rm). The e1RM kept for
the next suggestions follows a rise at once - the user reported RIR, so a rise is earned -
but only half of a fall, so that one bad day does not throw the loads back:

    kept = measured                         if measured >= previous
    kept = (previous + measured) / 2        otherwise

The suggested load aims at the middle of the prescribed rep range at the week's RIR, so
the same e1RM gives heavier loads as the plan's RIR falls week by week, and lighter ones
in a deload. It is rounded to the nearest LOAD_STEP_KG.

Bodyweight exercises (pull-ups, dips) work on the total load - the share of the body weight
the exercise moves plus the added load - so their e1RM includes the body. The suggestion
is the added load: the total minus the body's share, never below zero. While the body alone
is heavy enough, the suggestion stays at 0 kg and the reps grow instead, until the e1RM
asks for added load.
"""

from typing import Literal

from app.engine.one_rm import load_for

LOAD_STEP_KG = 2.5
# A change of the kept e1RM smaller than this share counts as holding the load.
HOLD_TOLERANCE = 0.01

Trend = Literal["first_estimate", "progressed", "held", "reduced"]


def next_e1rm(previous: float | None, measured: float) -> float:
    if previous is None or measured >= previous:
        return measured
    return (previous + measured) / 2


def trend(previous: float | None, kept: float) -> Trend:
    if previous is None:
        return "first_estimate"
    if kept > previous * (1 + HOLD_TOLERANCE):
        return "progressed"
    if kept < previous * (1 - HOLD_TOLERANCE):
        return "reduced"
    return "held"


def target_reps(rep_min: int, rep_max: int) -> int:
    """The middle of the rep range, rounded down."""
    return (rep_min + rep_max) // 2


def suggested_load(
    e1rm_kg: float, rep_min: int, rep_max: int, rir: int, step_kg: float = LOAD_STEP_KG
) -> float:
    load = load_for(e1rm_kg, target_reps(rep_min, rep_max), rir)
    return max(step_kg, round(load / step_kg) * step_kg)


def suggested_added_load(
    e1rm_kg: float,
    rep_min: int,
    rep_max: int,
    rir: int,
    body_load_kg: float,
    step_kg: float = LOAD_STEP_KG,
) -> float:
    """The load to add to the body's share; e1rm_kg is the e1RM of the total load."""
    total = load_for(e1rm_kg, target_reps(rep_min, rep_max), rir)
    return max(0.0, round((total - body_load_kg) / step_kg) * step_kg)


def warmup_load(working_kg: float, share: float, step_kg: float = LOAD_STEP_KG) -> float:
    """A ramp-up set's load: a share of the working load, rounded to the step."""
    return max(step_kg, round(working_kg * share / step_kg) * step_kg)
