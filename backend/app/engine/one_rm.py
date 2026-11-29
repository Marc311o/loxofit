"""Estimated one-repetition maximum (e1RM) from sets taken short of failure.

A set of `reps` with `rir` reps in reserve is treated as `reps + rir` reps to failure,
and Epley's formula turns load and reps to failure into the e1RM:

    e1RM = load * (1 + reps_to_failure / 30)

Worked example: 80 kg x 8 reps at RIR 2 -> 10 reps to failure -> 80 * (1 + 10/30) = 106.67 kg.
The inverse gives the load for a planned set: 106.67 kg, 8 reps at RIR 3 (11 to failure)
-> 106.67 / (1 + 11/30) = 78.05 kg.

Estimates from long sets are unreliable, so sets with more than MAX_REPS_TO_FAILURE are
left out.
"""

from collections.abc import Iterable

EPLEY_DIVISOR = 30
MAX_REPS_TO_FAILURE = 20


def reps_to_failure(reps: int, rir: int) -> int:
    return reps + rir


def e1rm(load_kg: float, reps: int, rir: int) -> float | None:
    """The e1RM a set shows; None when the set says nothing reliable about it."""
    to_failure = reps_to_failure(reps, rir)
    if load_kg <= 0 or reps < 1 or to_failure > MAX_REPS_TO_FAILURE:
        return None
    return load_kg * (1 + to_failure / EPLEY_DIVISOR)


def load_for(e1rm_kg: float, reps: int, rir: int) -> float:
    """The load that allows `reps` reps with `rir` reps in reserve."""
    return e1rm_kg / (1 + reps_to_failure(reps, rir) / EPLEY_DIVISOR)


def best_e1rm(sets: Iterable[tuple[float, int, int]]) -> float | None:
    """The highest e1RM of (load, reps, rir) sets - the later sets are the more tired ones."""
    estimates = [e for load, reps, rir in sets if (e := e1rm(load, reps, rir)) is not None]
    return max(estimates, default=None)
