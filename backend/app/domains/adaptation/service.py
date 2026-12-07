"""Adaptation: learn the e1RM of each exercise from finished workouts, suggest loads from it.

The arithmetic is in engine.one_rm and engine.adaptation; this module reads and writes it.
For bodyweight exercises the e1RM is of the total load (the body's share plus the added
load), so they need the body weight the workout copied from the profile - without it they
are left out.
"""

import uuid
from collections.abc import Iterable
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.domains.adaptation.enums import AdjustmentReason
from app.domains.adaptation.models import LoadAdjustment
from app.domains.adaptation.repository import LoadAdjustmentRepository
from app.domains.catalog.service import CatalogService
from app.domains.workouts.models import WorkoutLog
from app.engine.adaptation import next_e1rm, suggested_added_load, suggested_load, trend
from app.engine.one_rm import best_e1rm

_CENT = Decimal("0.01")


def _kg(value: float) -> Decimal:
    return Decimal(str(value)).quantize(_CENT)


def _body_load(factor: Decimal | None, body_weight_kg: Decimal | None) -> float | None:
    """The body's share of the load: 0 for external loads, None when it cannot be known."""
    if factor is None:
        return 0.0
    if body_weight_kg is None:
        return None
    return float(factor * body_weight_kg)


class AdaptationService:
    def __init__(self, db: AsyncSession, catalog: CatalogService) -> None:
        self.db = db
        self.repo = LoadAdjustmentRepository(db)
        self.catalog = catalog

    async def suggest(
        self,
        user_id: uuid.UUID,
        targets: Iterable[tuple[int, int, int, int]],
        body_weight_kg: Decimal | None,
    ) -> list[Decimal | None]:
        """A load for every (exercise, rep_min, rep_max, rir); None without an e1RM yet.

        For bodyweight exercises the load is the one to add to the body.
        """
        targets = list(targets)
        ids = {t[0] for t in targets}
        e1rms = await self.repo.current_e1rm(user_id, ids)
        factors = await self.catalog.get_bodyweight_factors(ids)
        loads: list[Decimal | None] = []
        for exercise_id, rep_min, rep_max, rir in targets:
            body = _body_load(factors.get(exercise_id), body_weight_kg)
            if exercise_id not in e1rms or body is None:
                loads.append(None)
            elif exercise_id in factors:
                e1rm = float(e1rms[exercise_id])
                loads.append(_kg(suggested_added_load(e1rm, rep_min, rep_max, rir, body)))
            else:
                loads.append(_kg(suggested_load(float(e1rms[exercise_id]), rep_min, rep_max, rir)))
        return loads

    async def learn(self, workout: WorkoutLog) -> list[LoadAdjustment]:
        """Records what the finished workout shows about each of its exercises.

        Does not commit - it belongs to the transaction that finishes the workout. Sets
        without RIR count at the exercise's target RIR.
        """
        ids = {e.exercise_id for e in workout.exercises if e.sets}
        kept = {
            k: float(v) for k, v in (await self.repo.current_e1rm(workout.user_id, ids)).items()
        }
        factors = await self.catalog.get_bodyweight_factors(ids)
        adjustments = []
        for exercise in workout.exercises:
            body = _body_load(factors.get(exercise.exercise_id), workout.body_weight_kg)
            if body is None:
                continue
            measured = best_e1rm(
                (
                    body + float(s.weight_kg),
                    s.reps,
                    exercise.target_rir if s.rir is None else s.rir,
                )
                for s in exercise.sets
            )
            if measured is None:
                continue
            previous = kept.get(exercise.exercise_id)
            new = next_e1rm(previous, measured)
            adjustment = LoadAdjustment(
                user_id=workout.user_id,
                exercise_id=exercise.exercise_id,
                workout_id=workout.id,
                measured_e1rm_kg=_kg(measured),
                previous_e1rm_kg=_kg(previous) if previous is not None else None,
                e1rm_kg=_kg(new),
                reason=AdjustmentReason(trend(previous, new)),
            )
            self.repo.add(adjustment)
            adjustments.append(adjustment)
            kept[exercise.exercise_id] = new  # the same exercise twice in one workout
        return adjustments
