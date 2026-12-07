"""Slows down password guessing: failed logins counted per e-mail and per client address.

Kept in memory - the API runs as a single process. A restart forgets the counts, which
is fine for what this is for: making guessing slow, not keeping a record.
"""

import math
import time
from collections import defaultdict, deque
from collections.abc import Callable

from app.domains.auth.exceptions import TooManyLoginAttemptsError

WINDOW_S = 15 * 60
# One account: a few typos are fine, a guessing run is not.
MAX_PER_EMAIL = 5
# One address: shared networks (a gym's Wi-Fi, a dorm) need more room.
MAX_PER_ADDRESS = 20


class LoginLimiter:
    def __init__(
        self,
        window_s: float = WINDOW_S,
        max_per_email: int = MAX_PER_EMAIL,
        max_per_address: int = MAX_PER_ADDRESS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.window_s = window_s
        self.limits = {"email": max_per_email, "address": max_per_address}
        self.clock = clock
        self._failures: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def check(self, email: str, address: str) -> None:
        """Raises while either the e-mail or the address has used up its failures."""
        now = self.clock()
        wait = 0.0
        for key in self._keys(email, address):
            failures = self._recent(key, now)
            if len(failures) >= self.limits[key[0]]:
                wait = max(wait, failures[0] + self.window_s - now)
        if wait > 0:
            raise TooManyLoginAttemptsError(retry_after=math.ceil(wait))

    def failed(self, email: str, address: str) -> None:
        now = self.clock()
        for key in self._keys(email, address):
            self._failures[key].append(now)

    def succeeded(self, email: str) -> None:
        """The account's owner got in - their typos are forgiven; the address's are not."""
        self._failures.pop(("email", email), None)

    def clear(self) -> None:
        self._failures.clear()

    @staticmethod
    def _keys(email: str, address: str) -> tuple[tuple[str, str], tuple[str, str]]:
        return ("email", email), ("address", address)

    def _recent(self, key: tuple[str, str], now: float) -> deque[float]:
        failures = self._failures.get(key)
        if failures is None:
            return deque()
        while failures and failures[0] <= now - self.window_s:
            failures.popleft()
        if not failures:
            del self._failures[key]
        return failures


login_limiter = LoginLimiter()
