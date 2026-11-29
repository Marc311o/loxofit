import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Numeric,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.domains.adaptation.enums import AdjustmentReason


class LoadAdjustment(Base):
    """What a workout taught about an exercise: the e1RM measured and the one kept.

    Append-only - the newest row for (user, exercise) holds the e1RM the loads are
    suggested from, the older rows are its history. Loads themselves are not stored: they
    depend on the targets of the session, so they are computed when a workout starts.
    """

    __tablename__ = "load_adjustments"
    __table_args__ = (
        Index(
            "ix_load_adjustments_user_id_exercise_id_created_at",
            "user_id",
            "exercise_id",
            "created_at",
        ),
        CheckConstraint("measured_e1rm_kg > 0", name="measured_e1rm_positive"),
        CheckConstraint("e1rm_kg > 0", name="e1rm_positive"),
        CheckConstraint("previous_e1rm_kg > 0", name="previous_e1rm_positive"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    exercise_id: Mapped[int] = mapped_column(
        ForeignKey("exercises.id", ondelete="RESTRICT"), index=True
    )
    workout_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("workout_logs.id", ondelete="SET NULL"), index=True
    )
    measured_e1rm_kg: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    previous_e1rm_kg: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    e1rm_kg: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    reason: Mapped[AdjustmentReason] = mapped_column(
        Enum(
            AdjustmentReason,
            name="adjustment_reason",
            values_callable=lambda e: [member.value for member in e],
        )
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
