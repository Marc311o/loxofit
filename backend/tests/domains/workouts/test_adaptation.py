"""Finishing a workout teaches the e1RM; the next workout suggests loads from it."""

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domains.adaptation.models import LoadAdjustment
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
