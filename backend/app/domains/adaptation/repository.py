import uuid
from collections.abc import Collection, Sequence
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.domains.adaptation.enums import AdjustmentReason
from app.domains.adaptation.models import LoadAdjustment


class LoadAdjustmentRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    def add(self, adjustment: LoadAdjustment) -> None:
        self.db.add(adjustment)

    async def current_e1rm(
        self, user_id: uuid.UUID, exercise_ids: Collection[int]
    ) -> dict[int, Decimal]:
        """The newest kept e1RM of every exercise that has one."""
        if not exercise_ids:
            return {}
        stmt = (
            select(LoadAdjustment.exercise_id, LoadAdjustment.e1rm_kg)
            .where(
                LoadAdjustment.user_id == user_id,
                LoadAdjustment.exercise_id.in_(exercise_ids),
            )
            .order_by(
                LoadAdjustment.exercise_id,
                LoadAdjustment.created_at.desc(),
                LoadAdjustment.id.desc(),
            )
            .ext(distinct_on(LoadAdjustment.exercise_id))
        )
        return {exercise_id: e1rm for exercise_id, e1rm in await self.db.execute(stmt)}

    async def recent_progress(
        self, user_id: uuid.UUID, since: datetime, limit: int
    ) -> Sequence[LoadAdjustment]:
        """Exercises whose newest adjustment is a rise made after `since`, newest first.

        Only the newest row counts: a rise that a later workout took back is no progress.
        """
        newest = (
            select(LoadAdjustment)
            .where(LoadAdjustment.user_id == user_id)
            .order_by(
                LoadAdjustment.exercise_id,
                LoadAdjustment.created_at.desc(),
                LoadAdjustment.id.desc(),
            )
            .ext(distinct_on(LoadAdjustment.exercise_id))
            .subquery()
        )
        adjustment = aliased(LoadAdjustment, newest)
        stmt = (
            select(adjustment)
            .where(
                adjustment.reason == AdjustmentReason.PROGRESSED,
                adjustment.created_at >= since,
            )
            .order_by(adjustment.created_at.desc(), adjustment.id.desc())
            .limit(limit)
        )
        return (await self.db.execute(stmt)).scalars().all()
