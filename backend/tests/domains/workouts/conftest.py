"""Shared setup: an active plan with two sessions a week, and helpers to drive a workout."""

import pytest
from httpx import AsyncClient

from app.domains.model_config.models import ModelConfig
from tests.conftest import API
from tests.domains.conftest import Catalog

PLANS = f"{API}/plans"
WORKOUTS = f"{API}/workouts"


@pytest.fixture
async def active_plan(
    client: AsyncClient, auth_headers: dict, catalog: Catalog, default_config: ModelConfig
) -> dict:
    """Upper A: bench press 3 sets (compound), cable fly 2 sets 12-15 reps (isolation)."""
    plan = (await client.post(PLANS, json={"name": "Plan"}, headers=auth_headers)).json()
    url = f"{PLANS}/{plan['id']}"
    week = {
        "sessions": [
            {
                "name": "Upper A",
                "exercises": [
                    {"exercise_id": catalog.exercises["bb_bench"].id, "sets": 3},
                    {
                        "exercise_id": catalog.exercises["cable_fly"].id,
                        "sets": 2,
                        "rep_min": 12,
                        "rep_max": 15,
                    },
                ],
            },
            {
                "name": "Upper B",
                "exercises": [{"exercise_id": catalog.exercises["lat_pulldown"].id, "sets": 3}],
            },
        ]
    }
    assert (await client.put(f"{url}/base-week", json=week, headers=auth_headers)).is_success
    assert (await client.post(f"{url}/progression", headers=auth_headers)).is_success
    response = await client.post(f"{url}/activate", headers=auth_headers)
    assert response.status_code == 200, response.text
    return response.json()


def session_id(plan: dict, week: int = 1, position: int = 1) -> str:
    return plan["weeks"][week - 1]["sessions"][position - 1]["id"]


async def start(client: AsyncClient, headers: dict, plan_session_id: str) -> dict:
    response = await client.post(
        WORKOUTS, json={"plan_session_id": plan_session_id}, headers=headers
    )
    assert response.status_code == 201, response.text
    return response.json()


def set_url(workout: dict, index: int = 0, number: int = 1) -> str:
    return f"{WORKOUTS}/{workout['id']}/exercises/{workout['exercises'][index]['id']}/sets/{number}"


async def log_set(client: AsyncClient, headers: dict, workout: dict, **body) -> dict:
    body = {"weight_kg": "60", "reps": 8, "rir": 2} | body
    response = await client.put(set_url(workout), json=body, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()
