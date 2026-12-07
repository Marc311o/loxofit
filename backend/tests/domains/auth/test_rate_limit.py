"""Failed logins are counted per e-mail and per address - guessing gets slow."""

import pytest
from httpx import AsyncClient

from app.domains.auth.exceptions import TooManyLoginAttemptsError
from app.domains.auth.rate_limit import LoginLimiter
from tests.conftest import API, USER_EMAIL, USER_PASSWORD

LOGIN = f"{API}/auth/login"


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_an_email_is_held_back_after_its_failures() -> None:
    clock = Clock()
    limiter = LoginLimiter(window_s=60, max_per_email=3, max_per_address=10, clock=clock)
    for _ in range(3):
        limiter.check("a@x.pl", "1.1.1.1")
        limiter.failed("a@x.pl", "1.1.1.1")
        clock.now += 1

    with pytest.raises(TooManyLoginAttemptsError) as error:
        limiter.check("a@x.pl", "2.2.2.2")  # another address doesn't help
    # the oldest failure (t=1000) leaves the window at t=1060; now t=1003
    assert error.value.headers == {"Retry-After": "57"}

    limiter.check("b@x.pl", "1.1.1.1")  # another account from the same address is fine
    clock.now = 1060
    limiter.check("a@x.pl", "1.1.1.1")  # the window moved on


def test_an_address_is_held_back_across_emails() -> None:
    limiter = LoginLimiter(window_s=60, max_per_email=3, max_per_address=4, clock=Clock())
    for n in range(4):
        limiter.failed(f"user{n}@x.pl", "1.1.1.1")

    with pytest.raises(TooManyLoginAttemptsError):
        limiter.check("someone-else@x.pl", "1.1.1.1")
    limiter.check("someone-else@x.pl", "2.2.2.2")


def test_a_success_forgives_the_email_but_not_the_address() -> None:
    limiter = LoginLimiter(window_s=60, max_per_email=2, max_per_address=3, clock=Clock())
    limiter.failed("a@x.pl", "1.1.1.1")
    limiter.failed("a@x.pl", "1.1.1.1")
    limiter.succeeded("a@x.pl")

    limiter.check("a@x.pl", "2.2.2.2")
    limiter.failed("a@x.pl", "1.1.1.1")  # the address' third failure
    with pytest.raises(TooManyLoginAttemptsError):
        limiter.check("b@x.pl", "1.1.1.1")


async def test_login_is_refused_after_five_wrong_passwords(
    client: AsyncClient, auth_headers: dict[str, str]
) -> None:
    wrong = {"username": USER_EMAIL, "password": "not-the-password"}
    for _ in range(5):
        assert (await client.post(LOGIN, data=wrong)).status_code == 401

    # even the right password waits now - the e-mail is spelled differently, too
    right = {"username": f" {USER_EMAIL.upper()} ", "password": USER_PASSWORD}
    response = await client.post(LOGIN, data=right)

    assert response.status_code == 429
    assert response.json()["code"] == "TOO_MANY_LOGIN_ATTEMPTS"
    assert 0 < int(response.headers["Retry-After"]) <= 15 * 60


async def test_a_successful_login_resets_the_count(
    client: AsyncClient, auth_headers: dict[str, str]
) -> None:
    wrong = {"username": USER_EMAIL, "password": "not-the-password"}
    right = {"username": USER_EMAIL, "password": USER_PASSWORD}
    for _ in range(4):
        await client.post(LOGIN, data=wrong)
    assert (await client.post(LOGIN, data=right)).status_code == 200

    for _ in range(4):
        assert (await client.post(LOGIN, data=wrong)).status_code == 401
    assert (await client.post(LOGIN, data=right)).status_code == 200
