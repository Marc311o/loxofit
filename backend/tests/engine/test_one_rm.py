"""e1RM by Epley's formula from sets short of failure (see the module's worked example)."""

import pytest

from app.engine.one_rm import MAX_REPS_TO_FAILURE, best_e1rm, e1rm, load_for


def test_reps_in_reserve_count_as_reps_to_failure() -> None:
    assert e1rm(80, 8, 2) == pytest.approx(106.67, abs=0.01)
    assert e1rm(80, 10, 0) == e1rm(80, 8, 2)


def test_load_for_inverts_the_estimate() -> None:
    assert load_for(e1rm(80, 8, 2), 8, 2) == pytest.approx(80)
    assert load_for(106.67, 8, 3) == pytest.approx(78.05, abs=0.01)


@pytest.mark.parametrize(
    ("load", "reps", "rir"),
    [(0, 8, 2), (80, 0, 3), (40, MAX_REPS_TO_FAILURE, 1)],
)
def test_sets_that_say_nothing_reliable(load: float, reps: int, rir: int) -> None:
    assert e1rm(load, reps, rir) is None


def test_the_best_set_counts() -> None:
    sets = [(80, 8, 2), (80, 7, 1), (80, 6, 0)]  # the same e1RM falls as fatigue builds
    assert best_e1rm(sets) == e1rm(80, 8, 2)


def test_no_reliable_set_no_estimate() -> None:
    assert best_e1rm([(0, 10, 0)]) is None
    assert best_e1rm([]) is None
