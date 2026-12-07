from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm

from app.core.config import settings
from app.core.errors import ErrorResponse
from app.domains.auth.cookies import clear_refresh_cookie, set_refresh_cookie
from app.domains.auth.dependencies import AuthServiceDep, CurrentUser
from app.domains.auth.exceptions import InvalidCredentialsError
from app.domains.auth.rate_limit import login_limiter
from app.domains.auth.schemas import PasswordChange, RegisterRequest, TokenResponse
from app.domains.auth.service import IssuedTokens
from app.domains.users.schemas import UserRead

router = APIRouter(prefix="/auth", tags=["auth"])

RefreshCookie = Annotated[str | None, Cookie(alias=settings.REFRESH_COOKIE_NAME)]
_401 = {status.HTTP_401_UNAUTHORIZED: {"model": ErrorResponse}}


def _token_response(response: Response, tokens: IssuedTokens) -> TokenResponse:
    set_refresh_cookie(response, tokens.refresh_token)
    return TokenResponse(access_token=tokens.access_token, expires_in=tokens.expires_in)


@router.post(
    path="/register",
    status_code=status.HTTP_201_CREATED,
    responses={status.HTTP_409_CONFLICT: {"model": ErrorResponse}},
)
async def register(data: RegisterRequest, auth: AuthServiceDep) -> UserRead:
    user = await auth.register(data)
    return UserRead.model_validate(user)


@router.post(path="/refresh", responses=_401)
async def refresh(
    response: Response, auth: AuthServiceDep, refresh_token: RefreshCookie = None
) -> TokenResponse:
    tokens = await auth.refresh(refresh_token)
    return _token_response(response, tokens)


@router.post(
    "/login",
    responses={
        **_401,
        status.HTTP_403_FORBIDDEN: {"model": ErrorResponse},
        status.HTTP_429_TOO_MANY_REQUESTS: {"model": ErrorResponse},
    },
)
async def login(
    form: Annotated[OAuth2PasswordRequestForm, Depends()],
    request: Request,
    response: Response,
    auth: AuthServiceDep,
) -> TokenResponse:
    """Logs in. After 5 failed logins for an e-mail, or 20 from an address, within
    15 minutes, further attempts are refused (429, with Retry-After) until the window clears."""
    email = form.username.strip().lower()
    # behind Caddy, uvicorn's --proxy-headers puts the real client here
    address = request.client.host if request.client else "unknown"
    login_limiter.check(email, address)
    try:
        tokens = await auth.login(form.username, form.password)
    except InvalidCredentialsError:
        login_limiter.failed(email, address)
        raise
    login_limiter.succeeded(email)
    return _token_response(response, tokens)


@router.post(path="/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    response: Response, auth: AuthServiceDep, refresh_token: RefreshCookie = None
) -> None:
    await auth.logout(refresh_token)
    clear_refresh_cookie(response)


@router.post(
    path="/password",
    responses={**_401, status.HTTP_403_FORBIDDEN: {"model": ErrorResponse}},
)
async def change_password(
    data: PasswordChange, response: Response, user: CurrentUser, auth: AuthServiceDep
) -> TokenResponse:
    """Changes the password, ends the other sessions and returns new tokens for this one."""
    tokens = await auth.change_password(user, data)
    return _token_response(response, tokens)


@router.get(path="/me", responses=_401)
async def me(user: CurrentUser) -> UserRead:
    return UserRead.model_validate(user)
