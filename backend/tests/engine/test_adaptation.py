"""Kept e1RM, its trend and the load suggested from it."""

import pytest

from app.engine.adaptation import (
    LOAD_STEP_KG,
    next_e1rm,
    suggested_added_load,
    suggested_load,
    target_reps,
    trend,
    warmup_load,
)


def test_a_rise_is_kept_at_once() -> None:
    assert next_e1rm(100, 104) == 104
    assert next_e1rm(None, 90) == 90


def test_only_half_of_a_fall_is_kept() -> None:
    assert next_e1rm(100, 90) == 95


@pytest.mark.parametrize(
    ("previous", "kept", "expected"),
    [
        (None, 100, "first_estimate"),
        (100, 102, "progressed"),
        (100, 100.5, "held"),
        (100, 99.5, "held"),
        (100, 97, "reduced"),
    ],
)
def test_trend(previous: float | None, kept: float, expected: str) -> None:
    assert trend(previous, kept) == expected


def test_target_is_the_middle_of_the_rep_range() -> None:
    assert target_reps(6, 10) == 8
    assert target_reps(10, 15) == 12


def test_load_aims_at_the_middle_of_the_range_at_the_weeks_rir() -> None:
    # 106.67 / (1 + (8 + 3) / 30) = 78.05 -> 77.5
    assert suggested_load(106.67, 6, 10, 3) == 77.5


def test_lower_rir_means_a_heavier_load() -> None:
    loads = [suggested_load(120, 6, 10, rir) for rir in (4, 3, 2, 1)]
    assert loads == sorted(loads)
    assert loads[0] < loads[-1]


def test_load_is_never_below_one_step() -> None:
    assert suggested_load(3, 10, 15, 3) == LOAD_STEP_KG


def test_bodyweight_exercises_suggest_the_added_load() -> None:
    # 80 kg body, 10 kg added, 8 reps at RIR 2: e1RM 90 * (1 + 10/30) = 120;
    # the same targets -> total 90 -> 10 kg on top of the body
    assert suggested_added_load(120, 6, 10, 2, body_load_kg=80) == 10


def test_the_body_alone_can_be_enough() -> None:
    assert suggested_added_load(100, 6, 10, 2, body_load_kg=80) == 0


def test_warmup_loads_are_shares_of_the_working_load() -> None:
    assert [warmup_load(77.5, share) for share in (0.4, 0.6, 0.8)] == [30, 47.5, 62.5]
    assert warmup_load(2, 0.4) == LOAD_STEP_KG
