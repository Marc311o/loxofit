"""Finishing a workout teaches the e1RM; the next workout suggests loads from it."""

from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domains.adaptation.models import LoadAdjustment
from app.domains.catalog.enums import MovementPattern, MuscleGroup, MuscleRole
from app.domains.catalog.models import Exercise, ExerciseMuscleRole
from tests.conftest import API
from tests.domains.conftest import Catalog
from tests.domains.workouts.conftest import WORKOUTS, session_id, start


async def do_workout(
    client: AsyncClient, headers: dict, plan_session_id: str, sets: list[dict], finish: bool = True
) -> dict:
    """Logs `sets` on the workout's first exercise (the bench press)."""
    workout = await start(client, headers, plan_session_id)
    bench = workout["exercises"][0]["id"]
    for number, body in enumerate(sets, start=1):
        url = f"{WORKOUTS}/{workout['id']}/exercises/{bench}/sets/{number}"
        response = await client.put(url, json=body, headers=headers)
        assert response.status_code == 200, response.text
    action = "finish" if finish else "abandon"
    response = await client.post(f"{WORKOUTS}/{workout['id']}/{action}", json={}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def history(db: AsyncSession, exercise_id: int) -> list[LoadAdjustment]:
    stmt = (
        select(LoadAdjustment)
        .where(LoadAdjustment.exercise_id == exercise_id)
        .order_by(LoadAdjustment.id)
    )
    return list((await db.execute(stmt)).scalars())


async def test_the_first_workout_gives_the_first_estimate(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog, db: AsyncSession
) -> None:
    sets = [{"weight_kg": 80, "reps": 8, "rir": 2}, {"weight_kg": 80, "reps": 7, "rir": 1}]
    workout = await do_workout(client, auth_headers, session_id(active_plan), sets)

    [adjustment] = await history(db, catalog.exercises["bb_bench"].id)
    assert str(adjustment.measured_e1rm_kg) == str(adjustment.e1rm_kg) == "106.67"
    assert adjustment.previous_e1rm_kg is None
    assert adjustment.reason == "first_estimate"
    assert str(adjustment.workout_id) == workout["id"]


async def test_the_next_workout_suggests_a_load(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    await do_workout(
        client, auth_headers, session_id(active_plan), [{"weight_kg": 80, "reps": 8, "rir": 2}]
    )

    workout = await start(client, auth_headers, session_id(active_plan, week=2))
    bench = workout["exercises"][0]
    # week 2 of the default plan: RIR 2 -> 106.67 / (1 + (8 + 2) / 30) = 80.0
    assert bench["target_rir"] == 2
    assert bench["suggested_weight_kg"] == "80.00"


async def test_a_stronger_workout_progresses(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog, db: AsyncSession
) -> None:
    await do_workout(
        client, auth_headers, session_id(active_plan), [{"weight_kg": 80, "reps": 8, "rir": 2}]
    )
    await do_workout(
        client,
        auth_headers,
        session_id(active_plan, week=2),
        [{"weight_kg": 85, "reps": 8, "rir": 2}],
    )

    first, second = await history(db, catalog.exercises["bb_bench"].id)
    assert second.reason == "progressed"
    assert second.previous_e1rm_kg == first.e1rm_kg
    assert str(second.e1rm_kg) == "113.33"


async def test_a_weaker_workout_lowers_the_e1rm_by_half_the_drop(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog, db: AsyncSession
) -> None:
    await do_workout(
        client, auth_headers, session_id(active_plan), [{"weight_kg": 90, "reps": 10, "rir": 0}]
    )
    await do_workout(
        client,
        auth_headers,
        session_id(active_plan, week=2),
        [{"weight_kg": 80, "reps": 10, "rir": 0}],
    )

    _, second = await history(db, catalog.exercises["bb_bench"].id)
    assert second.reason == "reduced"
    assert (str(second.measured_e1rm_kg), str(second.e1rm_kg)) == ("106.67", "113.33")


async def test_missing_rir_counts_as_the_target(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog, db: AsyncSession
) -> None:
    # week 1 targets RIR 3: 80 kg x 8 -> 11 to failure -> 80 * (1 + 11/30) = 109.33
    await do_workout(client, auth_headers, session_id(active_plan), [{"weight_kg": 80, "reps": 8}])

    [adjustment] = await history(db, catalog.exercises["bb_bench"].id)
    assert str(adjustment.e1rm_kg) == "109.33"


async def test_sets_without_load_teach_nothing(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog, db: AsyncSession
) -> None:
    await do_workout(
        client, auth_headers, session_id(active_plan), [{"weight_kg": 0, "reps": 12, "rir": 2}]
    )
    assert await history(db, catalog.exercises["bb_bench"].id) == []


async def test_an_abandoned_workout_teaches_nothing(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog, db: AsyncSession
) -> None:
    await do_workout(
        client,
        auth_headers,
        session_id(active_plan),
        [{"weight_kg": 80, "reps": 8, "rir": 2}],
        finish=False,
    )
    assert await history(db, catalog.exercises["bb_bench"].id) == []


async def test_a_replaced_exercise_gets_its_own_suggestion(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog
) -> None:
    await do_workout(
        client, auth_headers, session_id(active_plan), [{"weight_kg": 80, "reps": 8, "rir": 2}]
    )

    workout = await start(client, auth_headers, session_id(active_plan, week=2))
    fly = workout["exercises"][1]
    response = await client.put(
        f"{WORKOUTS}/{workout['id']}/exercises/{fly['id']}/exercise",
        json={"exercise_id": catalog.exercises["bb_bench"].id},
        headers=auth_headers,
    )
    replaced = response.json()["exercises"][1]
    # fly's 12-15 reps at RIR 2 on the bench's e1RM: 106.67 / (1 + (13 + 2) / 30) = 71.11 -> 70
    assert replaced["suggested_weight_kg"] == "70.00"


# -- bodyweight exercises ---------------------------------------------------------------


@pytest.fixture
async def pull_up(db: AsyncSession, catalog: Catalog) -> Exercise:
    """A pull-up that moves the whole body (bodyweight_factor 1)."""
    exercise = Exercise(
        code="pullup",
        name_en="Pull-up",
        name_pl="Podciąganie",
        main_group=MuscleGroup.BACK,
        movement_pattern=MovementPattern.VERTICAL_PULL,
        is_compound=True,
        fatigue_cost=3,
        complexity=2,
        bodyweight_factor=Decimal("1"),
        muscle_roles=[ExerciseMuscleRole(muscle=catalog.muscles["lats"], role=MuscleRole.PRIMARY)],
        equipment=[],
    )
    db.add(exercise)
    await db.flush()
    return exercise


async def pull_up_workout(
    client: AsyncClient, headers: dict, plan_session_id: str, pull_up: Exercise
) -> dict:
    """Starts Upper B with its lat pulldown replaced by pull-ups."""
    workout = await start(client, headers, plan_session_id)
    pulldown = workout["exercises"][0]
    response = await client.put(
        f"{WORKOUTS}/{workout['id']}/exercises/{pulldown['id']}/exercise",
        json={"exercise_id": pull_up.id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


async def finish_with(client: AsyncClient, headers: dict, workout: dict, **body) -> None:
    exercise = workout["exercises"][0]["id"]
    url = f"{WORKOUTS}/{workout['id']}/exercises/{exercise}/sets/1"
    assert (await client.put(url, json=body, headers=headers)).status_code == 200
    response = await client.post(f"{WORKOUTS}/{workout['id']}/finish", json={}, headers=headers)
    assert response.status_code == 200, response.text


async def set_body_weight(client: AsyncClient, headers: dict, weight_kg: float) -> None:
    profile = {"experience": "intermediate", "days_per_week": 3, "weight_kg": weight_kg}
    response = await client.put(f"{API}/users/me/profile", json=profile, headers=headers)
    assert response.status_code == 200, response.text


async def test_pull_ups_count_the_body(
    client: AsyncClient, auth_headers: dict, active_plan: dict, pull_up: Exercise, db: AsyncSession
) -> None:
    await set_body_weight(client, auth_headers, 80)
    workout = await pull_up_workout(
        client, auth_headers, session_id(active_plan, position=2), pull_up
    )
    assert workout["exercises"][0]["bodyweight_factor"] == "1.00"
    # a warm-up the engine times, but no percentages of the added load to show
    assert workout["exercises"][0]["warm_up"] is True
    assert workout["exercises"][0]["warmup_sets"] == []

    await finish_with(client, auth_headers, workout, weight_kg=10, reps=8, rir=2)

    # (80 + 10) * (1 + 10/30) = 120
    [adjustment] = await history(db, pull_up.id)
    assert str(adjustment.e1rm_kg) == "120.00"


async def test_pull_ups_suggest_the_added_load(
    client: AsyncClient, auth_headers: dict, active_plan: dict, pull_up: Exercise
) -> None:
    await set_body_weight(client, auth_headers, 80)
    first = await pull_up_workout(
        client, auth_headers, session_id(active_plan, position=2), pull_up
    )
    await finish_with(client, auth_headers, first, weight_kg=10, reps=8, rir=2)

    # week 2, RIR 2, 6-10 reps: 120 / (1 + 10/30) = 90 total -> 10 kg on top of 80 kg
    second = await pull_up_workout(
        client, auth_headers, session_id(active_plan, week=2, position=2), pull_up
    )
    assert second["exercises"][0]["suggested_weight_kg"] == "10.00"


async def test_the_body_alone_can_be_the_suggestion(
    client: AsyncClient, auth_headers: dict, active_plan: dict, pull_up: Exercise
) -> None:
    await set_body_weight(client, auth_headers, 80)
    first = await pull_up_workout(
        client, auth_headers, session_id(active_plan, position=2), pull_up
    )
    await finish_with(client, auth_headers, first, weight_kg=0, reps=6, rir=1)

    # 80 * (1 + 7/30) = 98.67; week 2: 98.67 / (1 + 10/30) = 74 total < 80 kg body -> 0 kg
    second = await pull_up_workout(
        client, auth_headers, session_id(active_plan, week=2, position=2), pull_up
    )
    assert second["exercises"][0]["suggested_weight_kg"] == "0.00"


async def test_pull_ups_need_the_body_weight(
    client: AsyncClient, auth_headers: dict, active_plan: dict, pull_up: Exercise, db: AsyncSession
) -> None:
    workout = await pull_up_workout(
        client, auth_headers, session_id(active_plan, position=2), pull_up
    )
    await finish_with(client, auth_headers, workout, weight_kg=10, reps=8, rir=2)

    assert await history(db, pull_up.id) == []
