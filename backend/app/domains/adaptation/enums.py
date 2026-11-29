import enum


class AdjustmentReason(enum.StrEnum):
    """How the kept e1RM changed (engine.adaptation.trend)."""

    FIRST_ESTIMATE = "first_estimate"  # the first workout with the exercise
    PROGRESSED = "progressed"  # up by more than the tolerance
    HELD = "held"  # within the tolerance
    REDUCED = "reduced"  # down by more than the tolerance
