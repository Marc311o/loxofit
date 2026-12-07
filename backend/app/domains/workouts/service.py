"""Workouts: start one from a session of the active plan, log its sets, finish it.

A workout copies its targets when it starts; the plan's later edits do not change it.
"""

import uuid
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Annotated

from fastapi import Depends
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import SessionDep
from app.core.pagination import Page, PageParams
from app.domains.adaptation.service import AdaptationService
from app.domains.catalog.exceptions import ExerciseNotFoundError
from app.domains.catalog.service import CatalogService, CatalogServiceDep
from app.domains.model_config.service import ModelConfigService, ModelConfigServiceDep
from app.domains.plans.engine_adapter import build_config, build_session, build_spec
from app.domains.plans.exceptions import NoActivePlanError
from app.domains.plans.models import Plan, PlanSession, PlanWeek
from app.domains.plans.repository import PlanRepository
from app.domains.plans.service import PlanService
from app.domains.users.models import User
from app.domains.users.repository import UserRepository
from app.domains.workouts.enums import SessionState, WorkoutStatus
from app.domains.workouts.exceptions import (
    ExerciseHasSetsError,
    LoggedExerciseNotFoundError,
    NoWorkoutInProgressError,
    PlanCompletedError,
    SessionAlreadyDoneError,
    SessionNotFoundError,
    SetNotFoundError,
    UnknownTimeZoneError,
    WorkoutEmptyError,
    WorkoutInProgressError,
    WorkoutNotFoundError,
    WorkoutNotInProgressError,
)
from app.domains.workouts.models import LoggedExercise, LoggedSet, WorkoutLog
from app.domains.workouts.repository import WorkoutRepository
from app.domains.workouts.schemas import (
    SUMMARY_WEEKS,
    ExerciseProgress,
    ExerciseReplace,
    LoggedExerciseRead,
    LoggedSetRead,
    QueueSession,
    QueueWeek,
    SetWrite,
    TrainingSummary,
    TrainingWeek,
    WarmupSet,
    WorkoutDetail,
    WorkoutFinish,
    WorkoutQueue,
    WorkoutStart,
    WorkoutSummary,
)
from app.engine.adaptation import warmup_load
from app.engine.timing import needs_warmup, rep_range, rest_s, session_duration_s
from app.engine.types import EngineConfig, ExerciseSpec

# A workout closed this long after its last set ended with that set - the user forgot
# to press "finish", and the hours in between were no training.
FINISH_GRACE = timedelta(hours=1)
PROGRESS_WINDOW = timedelta(days=28)
PROGRESS_LIMIT = 5


def _target_reps(
    rep_min: int | None, rep_max: int | None, spec: ExerciseSpec, config: EngineConfig
) -> tuple[int, int]:
    """The prescribed rep range; what the plan leaves open comes from the engine's default."""
    low, high = rep_range(spec, config)
    return rep_min or low, rep_max or high


class WorkoutService:
    def __init__(
        self, db: AsyncSession, model_configs: ModelConfigService, catalog: CatalogService
    ) -> None:
        self.db = db
        self.repo = WorkoutRepository(db)
        self.adaptation = AdaptationService(db, catalog)
        self.users = UserRepository(db)
        self.model_configs = model_configs
        self.catalog = catalog

    # -- queries ------------------------------------------------------------

    async def get_current(self, user: User) -> WorkoutDetail:
        workout = await self.repo.get_in_progress(user.id)
        if workout is None:
            raise NoWorkoutInProgressError()
        return await self._detail(user, workout)

    async def get(self, user: User, workout_id: uuid.UUID) -> WorkoutDetail:
        return await self._detail(user, await self._get_owned(user, workout_id))

    async def list_finished(self, user: User, params: PageParams) -> Page[WorkoutSummary]:
        items, total = await self.repo.list_finished(user.id, params.offset, params.size)
        return Page.create([WorkoutSummary.model_validate(w) for w in items], total, params)

    async def queue(self, user: User) -> WorkoutQueue:
        plan, states = await self._active_plan_states(user)
        in_progress = await self.repo.get_in_progress(user.id)
        week = _current_week(plan, states)
        sessions = [s for w in plan.weeks for s in w.sessions]
        return WorkoutQueue(
            plan_id=plan.id,
            plan_name=plan.name,
            num_weeks=plan.num_weeks,
            sessions_done=sum(states.get(s.id) == WorkoutStatus.FINISHED for s in sessions),
            sessions_total=len(sessions),
            completed=week is None,
            current_week=_queue_week(week, states, await self._minutes(plan, week))
            if week
            else None,
            next_session_id=_next_session(week, states) if week else None,
            workout_in_progress_id=in_progress.id if in_progress else None,
        )

    # -- commands -----------------------------------------------------------

    async def close_week(self, user: User) -> WorkoutQueue:
        """Skips what is left of the current week, so that the queue moves to the next one."""
        plan, states = await self._active_plan_states(user)
        week = _current_week(plan, states)
        if week is None:
            raise PlanCompletedError()
        if any(states.get(s.id) == WorkoutStatus.IN_PROGRESS for s in week.sessions):
            raise WorkoutInProgressError()
        now = datetime.now(UTC)
        for session in week.sessions:
            if session.id not in states:
                self.repo.add(
                    WorkoutLog(
                        user_id=user.id,
                        plan_session_id=session.id,
                        session_name=session.name,
                        status=WorkoutStatus.SKIPPED,
                        started_at=now,
                        finished_at=now,
                    )
                )
        await self.db.commit()
        return await self.queue(user)

    async def start(self, user: User, data: WorkoutStart) -> WorkoutDetail:
        if await self.repo.has_in_progress(user.id):
            raise WorkoutInProgressError()
        session = await self.repo.get_session(data.plan_session_id, user.id, active_plan=True)
        if session is None:
            raise SessionNotFoundError()
        if await self.repo.is_session_done(session.id):
            raise SessionAlreadyDoneError()

        config, specs = await self._engine_context(
            session, [e.exercise_id for e in session.exercises]
        )
        profile = await self.users.get_profile(user.id)
        body_weight = profile.weight_kg if profile else None

        workout = WorkoutLog(
            user_id=user.id,
            plan_session_id=session.id,
            session_name=session.name,
            body_weight_kg=round(Decimal(str(body_weight)), 2) if body_weight else None,
            exercises=[],
        )
        for position, p in enumerate(session.exercises, start=1):
            low, high = _target_reps(p.rep_min, p.rep_max, specs[p.exercise_id], config)
            workout.exercises.append(
                LoggedExercise(
                    position=position,
                    prescribed_exercise_id=p.id,
                    exercise_id=p.exercise_id,
                    target_sets=p.sets,
                    target_rep_min=low,
                    target_rep_max=high,
                    target_rir=session.week.rir,
                    sets=[],
                )
            )

        suggestions = await self.adaptation.suggest(
            user.id,
            (
                (e.exercise_id, e.target_rep_min, e.target_rep_max, e.target_rir)
                for e in workout.exercises
            ),
            workout.body_weight_kg,
        )
        for exercise, load in zip(workout.exercises, suggestions, strict=True):
            exercise.suggested_weight_kg = load

        self.repo.add(workout)
        try:
            await self.db.commit()
        except IntegrityError:  # another start won the race for the one in-progress slot
            await self.db.rollback()
            raise WorkoutInProgressError() from None
        return await self.get(user, workout.id)

    async def save_set(
        self,
        user: User,
        workout_id: uuid.UUID,
        logged_id: uuid.UUID,
        set_number: int,
        data: SetWrite,
    ) -> WorkoutDetail:
        """Creates or corrects set `set_number` - repeating the same request changes nothing."""
        workout = await self._get_open(user, workout_id)
        exercise = self._exercise(workout, logged_id)
        current = next((s for s in exercise.sets if s.set_number == set_number), None)
        if current is None:
            current = LoggedSet(set_number=set_number, completed_at=datetime.now(UTC))
            exercise.sets.append(current)
        current.weight_kg = data.weight_kg
        current.reps = data.reps
        current.rir = data.rir
        await self.db.commit()
        return await self.get(user, workout.id)

    async def delete_set(
        self, user: User, workout_id: uuid.UUID, logged_id: uuid.UUID, set_number: int
    ) -> WorkoutDetail:
        workout = await self._get_open(user, workout_id)
        exercise = self._exercise(workout, logged_id)
        current = next((s for s in exercise.sets if s.set_number == set_number), None)
        if current is None:
            raise SetNotFoundError()
        exercise.sets.remove(current)
        await self.db.commit()
        return await self.get(user, workout.id)

    async def replace_exercise(
        self, user: User, workout_id: uuid.UUID, logged_id: uuid.UUID, data: ExerciseReplace
    ) -> WorkoutDetail:
        """Another exercise in this workout - and with `in_plan`, in the rest of the plan."""
        workout = await self._get_open(user, workout_id)
        exercise = self._exercise(workout, logged_id)
        if exercise.exercise_id == data.exercise_id:
            return await self._detail(user, workout)
        if exercise.sets:
            raise ExerciseHasSetsError()
        if not await self.catalog.get_existing_exercise_ids({data.exercise_id}):
            raise ExerciseNotFoundError()

        prescribed = (
            await self.repo.get_prescribed(exercise.prescribed_exercise_id)
            if exercise.prescribed_exercise_id
            else None
        )
        session = await self._session(user, workout)
        # before a swap in the plan, which reloads the plan's sessions without their week
        engine = await self._engine_context(session, [data.exercise_id]) if session else None
        if data.in_plan and prescribed is not None and session is not None:
            # the slot's entry now - the plan may have been swapped since the workout started
            current = next((e for e in session.exercises if e.slot == prescribed.slot), None)
            if current is not None:
                plans = PlanService(self.db, self.model_configs, self.catalog)
                replaced = await plans.swap_in_plan(
                    user, session.week.plan_id, current.id, data.exercise_id
                )
                # this workout's session is not done yet, so its entry was replaced too
                prescribed = replaced.get(current.id, current)
                exercise.prescribed_exercise_id = prescribed.id
        if prescribed is not None and engine is not None:
            config, specs = engine
            exercise.target_rep_min, exercise.target_rep_max = _target_reps(
                prescribed.rep_min, prescribed.rep_max, specs[data.exercise_id], config
            )
        exercise.exercise_id = data.exercise_id
        [exercise.suggested_weight_kg] = await self.adaptation.suggest(
            user.id,
            [
                (
                    data.exercise_id,
                    exercise.target_rep_min,
                    exercise.target_rep_max,
                    exercise.target_rir,
                )
            ],
            workout.body_weight_kg,
        )
        await self.db.commit()
        return await self.get(user, workout.id)

    async def finish(self, user: User, workout_id: uuid.UUID, data: WorkoutFinish) -> WorkoutDetail:
        workout = await self._get_open(user, workout_id)
        if not any(e.sets for e in workout.exercises):
            raise WorkoutEmptyError()
        workout.status = WorkoutStatus.FINISHED
        now = datetime.now(UTC)
        last_set = max(s.completed_at for e in workout.exercises for s in e.sets)
        workout.finished_at = now if now - last_set <= FINISH_GRACE else last_set
        workout.session_rpe = data.session_rpe
        workout.notes = data.notes
        await self.adaptation.learn(workout)
        await self.db.commit()
        return await self.get(user, workout.id)

    async def abandon(self, user: User, workout_id: uuid.UUID) -> WorkoutDetail:
        """Ends the workout without counting it - its session stays in the queue."""
        workout = await self._get_open(user, workout_id)
        workout.status = WorkoutStatus.ABANDONED
        workout.finished_at = datetime.now(UTC)
        await self.db.commit()
        return await self.get(user, workout.id)

    async def summary(self, user: User, tz: str) -> TrainingSummary:
        """The last weeks in numbers, and the exercises that went up lately."""
        if not await self.repo.is_time_zone(tz):
            raise UnknownTimeZoneError()
        current, counts = await self.repo.weekly_counts(user.id, tz, SUMMARY_WEEKS)
        weeks = [current - timedelta(weeks=n) for n in reversed(range(SUMMARY_WEEKS))]
        progress = await self.adaptation.repo.recent_progress(
            user.id, datetime.now(UTC) - PROGRESS_WINDOW, PROGRESS_LIMIT
        )
        return TrainingSummary(
            weeks=[
                TrainingWeek(
                    week_start=week,
                    workouts=counts.get(week, (0, 0))[0],
                    sets=counts.get(week, (0, 0))[1],
                )
                for week in weeks
            ],
            progress=[
                ExerciseProgress(
                    exercise_id=a.exercise_id,
                    previous_e1rm_kg=a.previous_e1rm_kg,
                    e1rm_kg=a.e1rm_kg,
                    changed_at=a.created_at,
                )
                for a in progress
                if a.previous_e1rm_kg is not None
            ],
        )

    # -- helpers ------------------------------------------------------------

    async def _get_owned(self, user: User, workout_id: uuid.UUID) -> WorkoutLog:
        workout = await self.repo.get_for_user(workout_id, user.id, detail=True)
        if workout is None:
            raise WorkoutNotFoundError()
        return workout

    async def _get_open(self, user: User, workout_id: uuid.UUID) -> WorkoutLog:
        workout = await self._get_owned(user, workout_id)
        if workout.status != WorkoutStatus.IN_PROGRESS:
            raise WorkoutNotInProgressError()
        return workout

    @staticmethod
    def _exercise(workout: WorkoutLog, logged_id: uuid.UUID) -> LoggedExercise:
        exercise = next((e for e in workout.exercises if e.id == logged_id), None)
        if exercise is None:
            raise LoggedExerciseNotFoundError()
        return exercise

    async def _minutes(self, plan: Plan, week: PlanWeek) -> dict[uuid.UUID, int]:
        """The engine's estimate of each session's time, in whole minutes."""
        config = build_config(await self.model_configs.get(plan.config_id))
        ids = {e.exercise_id for s in week.sessions for e in s.exercises}
        roles = await self.catalog.get_exercise_roles(ids) if ids else {}
        specs = {exercise_id: build_spec(r) for exercise_id, r in roles.items()}
        return {
            s.id: round(session_duration_s(build_session(s, specs), config) / 60)
            for s in week.sessions
        }

    async def _active_plan_states(self, user: User) -> tuple[Plan, dict[uuid.UUID, WorkoutStatus]]:
        plans = PlanRepository(self.db)
        plan_id = await plans.get_active_id(user.id)
        plan = await plans.get_for_user(plan_id, user.id, detail=True) if plan_id else None
        if plan is None:
            raise NoActivePlanError()
        states = await self.repo.session_states([s.id for w in plan.weeks for s in w.sessions])
        return plan, states

    async def _session(self, user: User, workout: WorkoutLog) -> PlanSession | None:
        if workout.plan_session_id is None:
            return None
        return await self.repo.get_session(workout.plan_session_id, user.id)

    async def _engine_context(
        self, session: PlanSession, exercise_ids: list[int]
    ) -> tuple[EngineConfig, dict[int, ExerciseSpec]]:
        config = build_config(await self.model_configs.get(session.week.plan.config_id))
        roles = await self.catalog.get_exercise_roles(exercise_ids) if exercise_ids else {}
        return config, {exercise_id: build_spec(r) for exercise_id, r in roles.items()}

    async def _detail(self, user: User, workout: WorkoutLog) -> WorkoutDetail:
        session = await self._session(user, workout)
        ids = [e.exercise_id for e in workout.exercises]
        if session is not None:
            config, specs = await self._engine_context(session, ids)
        else:  # the plan is gone - no config to take the rest times from
            config = None
            roles = await self.catalog.get_exercise_roles(ids) if ids else {}
            specs = {exercise_id: build_spec(r) for exercise_id, r in roles.items()}

        factors = await self.catalog.get_bodyweight_factors(set(ids))

        return WorkoutDetail(
            id=workout.id,
            status=workout.status,
            session_name=workout.session_name,
            plan_session_id=workout.plan_session_id,
            started_at=workout.started_at,
            finished_at=workout.finished_at,
            session_rpe=workout.session_rpe,
            week_number=session.week.week_number if session else None,
            is_deload=session.week.is_deload if session else None,
            body_weight_kg=workout.body_weight_kg,
            notes=workout.notes,
            exercises=_exercises(workout.exercises, specs, factors, config),
        )


_CLOSED = (WorkoutStatus.FINISHED, WorkoutStatus.SKIPPED)


def _current_week(plan: Plan, states: Mapping[uuid.UUID, WorkoutStatus]) -> PlanWeek | None:
    """The first week with a session not yet finished or skipped; None when the plan is done."""
    return next(
        (w for w in plan.weeks if any(states.get(s.id) not in _CLOSED for s in w.sessions)),
        None,
    )


def _next_session(week: PlanWeek, states: Mapping[uuid.UUID, WorkoutStatus]) -> uuid.UUID:
    """The session in progress, or else the first pending one."""
    for wanted in (WorkoutStatus.IN_PROGRESS, None):
        session = next((s for s in week.sessions if states.get(s.id) == wanted), None)
        if session is not None:
            return session.id
    raise AssertionError("the current week has a pending session")


def _queue_week(
    week: PlanWeek, states: Mapping[uuid.UUID, WorkoutStatus], minutes: Mapping[uuid.UUID, int]
) -> QueueWeek:
    return QueueWeek(
        week_number=week.week_number,
        is_deload=week.is_deload,
        rir=week.rir,
        sessions=[
            QueueSession(
                id=s.id,
                name=s.name,
                position=s.position,
                exercise_count=len(s.exercises),
                estimated_minutes=minutes[s.id],
                state=SessionState(states[s.id]) if s.id in states else SessionState.PENDING,
            )
            for s in week.sessions
        ],
    )


def _exercises(
    exercises: list[LoggedExercise],
    specs: Mapping[int, ExerciseSpec],
    factors: Mapping[int, Decimal],
    config: EngineConfig | None,
) -> list[LoggedExerciseRead]:
    """Rest and warm-up as the engine assumes them when it estimates the session's time."""
    result = []
    trained_primary: set[str] = set()
    for e in exercises:
        spec = specs[e.exercise_id]
        warm_up = needs_warmup(spec, trained_primary)
        result.append(
            LoggedExerciseRead(
                id=e.id,
                position=e.position,
                exercise_id=e.exercise_id,
                prescribed_exercise_id=e.prescribed_exercise_id,
                target_sets=e.target_sets,
                target_rep_min=e.target_rep_min,
                target_rep_max=e.target_rep_max,
                target_rir=e.target_rir,
                suggested_weight_kg=e.suggested_weight_kg,
                bodyweight_factor=factors.get(e.exercise_id),
                rest_seconds=rest_s(spec, config) if config else None,
                warm_up=warm_up,
                warmup_sets=_warmup_sets(e, factors, config) if warm_up and config else [],
                sets=[LoggedSetRead.model_validate(s) for s in e.sets],
            )
        )
        if spec.is_compound:
            trained_primary |= spec.primary_muscles()
    return result


def _warmup_sets(
    exercise: LoggedExercise, factors: Mapping[int, Decimal], config: EngineConfig
) -> list[WarmupSet]:
    """The ramp-up scheme, with loads when there is a working load to take shares of.
    None for a bodyweight exercise"""
    if exercise.exercise_id in factors:
        return []
    working = exercise.suggested_weight_kg
    if exercise.exercise_id in factors:  # added load is no base for shares of the total
        working = None
    return [
        WarmupSet(
            percent=round(share * 100),
            reps=reps,
            weight_kg=Decimal(str(warmup_load(float(working), share))).quantize(Decimal("0.01"))
            if working
            else None,
        )
        for share, reps in config.warmup_scheme
    ]


def get_workout_service(
    db: SessionDep, model_configs: ModelConfigServiceDep, catalog: CatalogServiceDep
) -> WorkoutService:
    return WorkoutService(db, model_configs, catalog)


WorkoutServiceDep = Annotated[WorkoutService, Depends(get_workout_service)]
