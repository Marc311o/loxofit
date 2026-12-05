"""Swapping an exercise for the rest of a plan - also once the plan has workouts."""

import uuid

from httpx import AsyncClient

from tests.domains.conftest import Catalog
from tests.domains.workouts.conftest import PLANS, WORKOUTS, log_set, session_id, start


def entry(plan: dict, week: int, position: int = 1, slot: int = 1) -> dict:
    session = plan["weeks"][week - 1]["sessions"][position - 1]
    return next(e for e in session["exercises"] if e["slot"] == slot)


def swap_url(plan: dict, entry_id: str) -> str:
    return f"{PLANS}/{plan['id']}/exercises/{entry_id}/exercise"


async def finish_first_session(client: AsyncClient, headers: dict, plan: dict) -> dict:
    workout = await start(client, headers, session_id(plan))
    await log_set(client, headers, workout)
    url = f"{WORKOUTS}/{workout['id']}/finish"
    assert (await client.post(url, json={}, headers=headers)).status_code == 200
    return workout


async def test_a_swap_leaves_the_sessions_done_as_trained(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog
) -> None:
    bench, curl = catalog.exercises["bb_bench"].id, catalog.exercises["cable_curl"].id
    workout = await finish_first_session(client, auth_headers, active_plan)
    # swapped from a later week - the entry decides the session and slot, not the week
    body = {"exercise_id": curl}
    response = await client.put(
        swap_url(active_plan, entry(active_plan, week=3)["id"]), json=body, headers=auth_headers
    )

    assert response.status_code == 200, response.text
    plan = response.json()
    first_week_a = plan["weeks"][0]["sessions"][0]["id"]
    assert plan["has_workouts"] is True
    assert plan["done_session_ids"] == [first_week_a]

    assert entry(plan, week=1)["exercise_id"] == bench  # done - stays as trained
    for week in range(2, len(plan["weeks"]) + 1):
        swapped, before = entry(plan, week), entry(active_plan, week)
        assert swapped["exercise_id"] == curl
        assert swapped["id"] != before["id"]  # a new entry, the old one is kept for history
        assert swapped["sets"] == before["sets"]
        assert (swapped["rep_min"], swapped["rep_max"]) == (None, None)  # the engine's range
        assert entry(plan, week, position=2) == entry(active_plan, week, position=2)

    # the workout still points at the entry it was trained with
    logged = (await client.get(f"{WORKOUTS}/{workout['id']}", headers=auth_headers)).json()
    first = logged["exercises"][0]
    assert first["exercise_id"] == bench
    assert first["prescribed_exercise_id"] == entry(active_plan, week=1)["id"]


async def test_a_swap_is_refused_for_what_is_not_there(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog
) -> None:
    bench_entry = entry(active_plan, week=1)["id"]
    cases = [
        # cable fly is already in Upper A
        (bench_entry, catalog.exercises["cable_fly"].id, 409, "EXERCISE_IN_SESSION"),
        (bench_entry, 999_999, 404, "EXERCISE_NOT_FOUND"),
        (str(uuid.uuid4()), catalog.exercises["cable_curl"].id, 404, "PLAN_EXERCISE_NOT_FOUND"),
    ]
    for entry_id, exercise_id, status, code in cases:
        body = {"exercise_id": exercise_id}
        url = swap_url(active_plan, entry_id)
        response = await client.put(url, json=body, headers=auth_headers)
        assert (response.status_code, response.json()["code"]) == (status, code)


async def test_a_swap_in_a_workout_can_go_into_the_plan(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog
) -> None:
    curl = catalog.exercises["cable_curl"].id
    workout = await start(client, auth_headers, session_id(active_plan))
    url = f"{WORKOUTS}/{workout['id']}/exercises/{workout['exercises'][0]['id']}/exercise"

    response = await client.put(
        url, json={"exercise_id": curl, "in_plan": True}, headers=auth_headers
    )

    assert response.status_code == 200, response.text
    plan = (await client.get(f"{PLANS}/{active_plan['id']}", headers=auth_headers)).json()
    # the workout's own session is not done, so it is swapped too - and the workout follows
    assert all(entry(plan, week)["exercise_id"] == curl for week in range(1, 6))
    swapped = response.json()["exercises"][0]
    assert swapped["exercise_id"] == curl
    assert swapped["prescribed_exercise_id"] == entry(plan, week=1)["id"]


async def test_a_swap_in_a_workout_alone_leaves_the_plan(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog
) -> None:
    workout = await start(client, auth_headers, session_id(active_plan))
    url = f"{WORKOUTS}/{workout['id']}/exercises/{workout['exercises'][0]['id']}/exercise"
    body = {"exercise_id": catalog.exercises["cable_curl"].id}
    assert (await client.put(url, json=body, headers=auth_headers)).status_code == 200

    plan = (await client.get(f"{PLANS}/{active_plan['id']}", headers=auth_headers)).json()
    assert plan["weeks"] == active_plan["weeks"]


async def test_a_workout_swap_finds_its_slot_after_the_plan_changed(
    client: AsyncClient, auth_headers: dict, active_plan: dict, catalog: Catalog
) -> None:
    workout = await start(client, auth_headers, session_id(active_plan))
    # the plan is swapped while the workout runs - the workout keeps what it started with
    body = {"exercise_id": catalog.exercises["cable_curl"].id}
    url = swap_url(active_plan, entry(active_plan, week=2)["id"])
    assert (await client.put(url, json=body, headers=auth_headers)).status_code == 200

    # then swapped again from the workout: the slot's current entry is replaced
    lat_pulldown = catalog.exercises["lat_pulldown"].id
    url = f"{WORKOUTS}/{workout['id']}/exercises/{workout['exercises'][0]['id']}/exercise"
    body = {"exercise_id": lat_pulldown, "in_plan": True}
    response = await client.put(url, json=body, headers=auth_headers)

    assert response.status_code == 200, response.text
    plan = (await client.get(f"{PLANS}/{active_plan['id']}", headers=auth_headers)).json()
    assert all(entry(plan, week)["exercise_id"] == lat_pulldown for week in range(1, 6))
    assert response.json()["exercises"][0]["prescribed_exercise_id"] == entry(plan, week=1)["id"]
