import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

from app.domains.workouts.enums import SessionState, WorkoutStatus

MAX_SETS_PER_EXERCISE = 10


class ORMSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class WriteSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------------------------------------------------------------------------
# Read
# ---------------------------------------------------------------------------


class LoggedSetRead(ORMSchema):
    set_number: int
    weight_kg: Decimal
    reps: int
    rir: int | None
    completed_at: datetime


class WarmupSet(BaseModel):
    """A ramp-up set before the working sets - advice only, it is not logged."""

    percent: int = Field(description="Share of the working load")
    reps: int
    weight_kg: Decimal | None = Field(
        description="Null without a suggested load, and for bodyweight exercises"
    )


class LoggedExerciseRead(ORMSchema):
    id: uuid.UUID
    position: int
    exercise_id: int
    prescribed_exercise_id: uuid.UUID | None
    target_sets: int
    target_rep_min: int
    target_rep_max: int
    target_rir: int
    suggested_weight_kg: Decimal | None = Field(
        description="For bodyweight exercises: the load added to the body"
    )
    bodyweight_factor: Decimal | None = Field(
        description="Share of the body weight the exercise moves; null - external load only"
    )
    rest_seconds: int | None = Field(description="Rest after a working set; null without a plan")
    warm_up: bool = Field(description="Ramp-up sets advised before the working sets")
    warmup_sets: list[WarmupSet] = Field(
        description="The engine's ramp-up scheme; empty without warm-up, without a plan "
        "and for bodyweight exercises"
    )
    sets: list[LoggedSetRead]


class WorkoutSummary(ORMSchema):
    id: uuid.UUID
    status: WorkoutStatus
    session_name: str
    plan_session_id: uuid.UUID | None
    started_at: datetime
    finished_at: datetime | None
    session_rpe: int | None


class WorkoutDetail(WorkoutSummary):
    week_number: int | None = Field(description="Week of the plan; null when the plan is gone")
    is_deload: bool | None
    body_weight_kg: Decimal | None
    notes: str | None
    exercises: list[LoggedExerciseRead]


class QueueSession(BaseModel):
    id: uuid.UUID
    name: str
    position: int
    exercise_count: int
    estimated_minutes: int = Field(description="The engine's estimate of the session's time")
    state: SessionState


class QueueWeek(BaseModel):
    week_number: int
    is_deload: bool
    rir: int
    sessions: list[QueueSession]


class WorkoutQueue(BaseModel):
    """The active plan's progress: the current week and the session to do next."""

    plan_id: uuid.UUID
    plan_name: str
    num_weeks: int
    sessions_done: int = Field(description="Finished sessions; skipped ones do not count")
    sessions_total: int
    completed: bool = Field(description="Every session has been finished or skipped")
    current_week: QueueWeek | None = Field(description="The first week with a pending session")
    next_session_id: uuid.UUID | None = Field(
        description="The session to do next - the one in progress, if any"
    )
    workout_in_progress_id: uuid.UUID | None


# ---------------------------------------------------------------------------
# Write
# ---------------------------------------------------------------------------


class WorkoutStart(WriteSchema):
    plan_session_id: uuid.UUID


class SetWrite(WriteSchema):
    weight_kg: Decimal = Field(ge=0, le=999, max_digits=5, decimal_places=2)
    reps: int = Field(ge=0, le=100)
    rir: int | None = Field(default=None, ge=0, le=5)


class ExerciseReplace(WriteSchema):
    exercise_id: int
    in_plan: bool = Field(
        default=False,
        description="Also in the plan: the same exercise slot in every session not done yet. "
        "No effect on a workout outside a plan",
    )


class WorkoutFinish(WriteSchema):
    session_rpe: int | None = Field(default=None, ge=1, le=10)
    notes: str | None = Field(default=None, max_length=500)


# ---------------------------------------------------------------------------
# Summary (the Start page)
# ---------------------------------------------------------------------------

SUMMARY_WEEKS = 6


class TrainingWeek(BaseModel):
    week_start: date = Field(description="Monday of the week, in the requested time zone")
    workouts: int = Field(description="Finished workouts started that week")
    sets: int = Field(description="Working sets logged in them")


class ExerciseProgress(BaseModel):
    exercise_id: int
    previous_e1rm_kg: Decimal
    e1rm_kg: Decimal
    changed_at: datetime


class TrainingSummary(BaseModel):
    weeks: list[TrainingWeek] = Field(
        description=f"The last {SUMMARY_WEEKS} weeks, oldest first - the current one last"
    )
    progress: list[ExerciseProgress] = Field(
        description="Exercises whose newest e1RM went up lately, newest first"
    )
