"""The queue: which session of the active plan comes next, and closing a week."""

from httpx import AsyncClient

from tests.domains.workouts.conftest import WORKOUTS, log_set, session_id, start

QUEUE = f"{WORKOUTS}/queue"


async def finish(client: AsyncClient, headers: dict, plan_session_id: str) -> None:
    workout = await start(client, headers, plan_session_id)
    await log_set(client, headers, workout)
    response = await client.post(f"{WORKOUTS}/{workout['id']}/finish", json={}, headers=headers)
    assert response.status_code == 200, response.text


def states(queue: dict) -> list[str]:
    return [s["state"] for s in queue["current_week"]["sessions"]]


async def test_queue_needs_an_active_plan(client: AsyncClient, auth_headers: dict) -> None:
    response = await client.get(QUEUE, headers=auth_headers)
    assert response.status_code == 404
    assert response.json()["code"] == "NO_ACTIVE_PLAN"


async def test_a_new_plan_starts_with_its_first_session(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    queue = (await client.get(QUEUE, headers=auth_headers)).json()

    assert queue["plan_id"] == active_plan["id"]
    assert (queue["sessions_done"], queue["sessions_total"]) == (0, 2 * active_plan["num_weeks"])
    assert queue["completed"] is False
    assert queue["current_week"]["week_number"] == 1
    assert [s["name"] for s in queue["current_week"]["sessions"]] == ["Upper A", "Upper B"]
    assert [s["exercise_count"] for s in queue["current_week"]["sessions"]] == [2, 1]
    upper_a, upper_b = (s["estimated_minutes"] for s in queue["current_week"]["sessions"])
    assert upper_a > upper_b > 0
    assert states(queue) == ["pending", "pending"]
    assert queue["next_session_id"] == session_id(active_plan)
    assert queue["workout_in_progress_id"] is None


async def test_the_session_in_progress_comes_next(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    workout = await start(client, auth_headers, session_id(active_plan, position=2))

    queue = (await client.get(QUEUE, headers=auth_headers)).json()
    assert queue["next_session_id"] == session_id(active_plan, position=2)
    assert queue["workout_in_progress_id"] == workout["id"]
    assert states(queue) == ["pending", "in_progress"]


async def test_a_session_done_out_of_order_is_passed_over(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    await finish(client, auth_headers, session_id(active_plan, position=2))

    queue = (await client.get(QUEUE, headers=auth_headers)).json()
    assert queue["next_session_id"] == session_id(active_plan, position=1)
    assert states(queue) == ["pending", "finished"]
    assert queue["sessions_done"] == 1


async def test_the_queue_moves_on_when_the_week_is_done(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    await finish(client, auth_headers, session_id(active_plan, position=1))
    await finish(client, auth_headers, session_id(active_plan, position=2))

    queue = (await client.get(QUEUE, headers=auth_headers)).json()
    assert queue["current_week"]["week_number"] == 2
    assert queue["next_session_id"] == session_id(active_plan, week=2)


async def test_an_abandoned_session_stays_pending(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    workout = await start(client, auth_headers, session_id(active_plan))
    await client.post(f"{WORKOUTS}/{workout['id']}/abandon", headers=auth_headers)

    queue = (await client.get(QUEUE, headers=auth_headers)).json()
    assert states(queue) == ["pending", "pending"]
    assert queue["next_session_id"] == session_id(active_plan)


async def test_closing_a_week_skips_what_is_left(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    await finish(client, auth_headers, session_id(active_plan, position=1))

    response = await client.post(f"{QUEUE}/close-week", headers=auth_headers)
    assert response.status_code == 200, response.text
    queue = response.json()
    assert queue["current_week"]["week_number"] == 2
    assert queue["sessions_done"] == 1

    response = await client.post(
        WORKOUTS,
        json={"plan_session_id": session_id(active_plan, position=2)},
        headers=auth_headers,
    )
    assert response.status_code == 409
    assert response.json()["code"] == "SESSION_ALREADY_DONE"


async def test_skipped_sessions_are_not_in_the_history(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    await client.post(f"{QUEUE}/close-week", headers=auth_headers)
    page = (await client.get(WORKOUTS, headers=auth_headers)).json()
    assert page["total"] == 0


async def test_a_week_with_a_workout_in_progress_cannot_be_closed(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    await start(client, auth_headers, session_id(active_plan))

    response = await client.post(f"{QUEUE}/close-week", headers=auth_headers)
    assert response.status_code == 409
    assert response.json()["code"] == "WORKOUT_IN_PROGRESS"


async def test_the_plan_is_completed_when_every_week_is_closed(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    for _ in range(active_plan["num_weeks"]):
        response = await client.post(f"{QUEUE}/close-week", headers=auth_headers)
        assert response.status_code == 200, response.text

    queue = response.json()
    assert queue["completed"] is True
    assert (queue["current_week"], queue["next_session_id"]) == (None, None)

    response = await client.post(f"{QUEUE}/close-week", headers=auth_headers)
    assert response.status_code == 409
    assert response.json()["code"] == "PLAN_COMPLETED"
