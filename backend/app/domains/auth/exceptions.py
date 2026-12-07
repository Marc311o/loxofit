from fastapi import status

from app.core.errors import AppError, AuthenticationError, PermissionDeniedError


class InvalidCredentialsError(AuthenticationError):
    code = "INVALID_CREDENTIALS"
    detail = "Invalid email or password"


class InactiveAccountError(PermissionDeniedError):
    code = "ACCOUNT_INACTIVE"
    detail = "The account is inactive"


class InvalidRefreshTokenError(AuthenticationError):
    code = "INVALID_REFRESH_TOKEN"
    detail = "Session expired, proceed to log in again"


class TooManyLoginAttemptsError(AppError):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    code = "TOO_MANY_LOGIN_ATTEMPTS"
    detail = "Too many failed logins - try again later"

    def __init__(self, retry_after: int) -> None:
        super().__init__()
        self.headers = {"Retry-After": str(retry_after)}
