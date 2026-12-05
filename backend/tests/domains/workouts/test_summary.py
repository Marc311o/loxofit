"""The Start page's summary: the last weeks in numbers, and what went up lately."""

from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.domains.adaptation.enums import AdjustmentReason
from app.domains.adaptation.models import LoadAdjustment
from app.domains.users.models import User
from tests.domains.conftest import Catalog
from tests.domains.workouts.conftest import WORKOUTS, log_set, session_id, set_url, start

SUMMARY = f"{WORKOUTS}/summary"


async def summary(client: AsyncClient, headers: dict, tz: str = "Europe/Warsaw") -> dict:
    response = await client.get(SUMMARY, params={"tz": tz}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_a_new_user_has_six_empty_weeks(client: AsyncClient, auth_headers: dict) -> None:
    data = await summary(client, auth_headers)

    mondays = [date.fromisoformat(w["week_start"]) for w in data["weeks"]]
    assert len(mondays) == 6
    assert all(monday.weekday() == 0 for monday in mondays)
    assert all(b - a == timedelta(weeks=1) for a, b in zip(mondays, mondays[1:], strict=False))
    assert all(w["workouts"] == 0 and w["sets"] == 0 for w in data["weeks"])
    assert data["progress"] == []


async def test_finished_workouts_count_in_their_week(
    client: AsyncClient, auth_headers: dict, active_plan: dict
) -> None:
    finished = await start(client, auth_headers, session_id(active_plan))
    await log_set(client, auth_headers, finished)
    body = {"weight_kg": "60", "reps": 8, "rir": 2}
    url = set_url(finished, number=2)
    assert (await client.put(url, json=body, headers=auth_headers)).status_code == 200
    url = f"{WORKOUTS}/{finished['id']}/finish"
    assert (await client.post(url, json={}, headers=auth_headers)).status_code == 200

    # an abandoned workout is no training done
    abandoned = await start(client, auth_headers, session_id(active_plan, position=2))
    await log_set(client, auth_headers, abandoned)
    url = f"{WORKOUTS}/{abandoned['id']}/abandon"
    assert (await client.post(url, headers=auth_headers)).status_code == 200

    this_week = (await summary(client, auth_headers))["weeks"][-1]
    assert (this_week["workouts"], this_week["sets"]) == (1, 2)


async def test_unknown_time_zone_is_rejected(client: AsyncClient, auth_headers: dict) -> None:
    response = await client.get(SUMMARY, params={"tz": "Mars/Olympus"}, headers=auth_headers)
    assert response.status_code == 422
    assert response.json()["code"] == "UNKNOWN_TIME_ZONE"


async def test_progress_lists_the_newest_rises(
    client: AsyncClient, auth_headers: dict, user: User, catalog: Catalog, db: AsyncSession
) -> None:
    now = datetime.now(UTC)

    def adjustment(code: str, previous: str | None, e1rm: str, reason, days_ago: float):
        return LoadAdjustment(
            user_id=user.id,
            exercise_id=catalog.exercises[code].id,
            measured_e1rm_kg=Decimal(e1rm),
            previous_e1rm_kg=Decimal(previous) if previous else None,
            e1rm_kg=Decimal(e1rm),
            reason=reason,
            created_at=now - timedelta(days=days_ago),
        )

    db.add_all(
        [
            # went up last week - progress
            adjustment("bb_bench", None, "100", AdjustmentReason.FIRST_ESTIMATE, 14),
            adjustment("bb_bench", "100", "106.67", AdjustmentReason.PROGRESSED, 7),
            # went up, then a later workout took it back - no progress
            adjustment("cable_fly", "30", "33", AdjustmentReason.PROGRESSED, 10),
            adjustment("cable_fly", "33", "31", AdjustmentReason.REDUCED, 3),
            # went up too long ago
            adjustment("cable_curl", "20", "22", AdjustmentReason.PROGRESSED, 40),
        ]
    )
    await db.flush()

    [progress] = (await summary(client, auth_headers))["progress"]
    assert progress["exercise_id"] == catalog.exercises["bb_bench"].id
    assert (progress["previous_e1rm_kg"], progress["e1rm_kg"]) == ("100.00", "106.67")
