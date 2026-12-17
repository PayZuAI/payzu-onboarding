"""Como o cliente prova quem é: o ID token Google da conta de serviço trocado pelo token da API (RFC 8693)."""

from __future__ import annotations

import json
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field

import urllib3

from .errors import AccountOpeningError, parse_object

TokenProvider = Callable[[], str]

EXCHANGE_PATH = "/oauth/token"
GRANT_TYPE = "urn:ietf:params:oauth:grant-type:token-exchange"
ID_TOKEN_TYPE = "urn:ietf:params:oauth:token-type:id_token"
DEFAULT_EXPIRES_IN = 900
# O token é renovado um minuto antes de vencer; um token que vive menos de dois minutos, na metade da vida.
RENEWAL_MARGIN_SECONDS = 60.0


@dataclass(frozen=True)
class GoogleAuth:
    """O ID token da conta de serviço Google em que o processo roda (Cloud Run, GCE ou credenciais locais).

    Use o extra `google` na instalação pelo Git, conforme o README.
    """

    audience: str | None = None


@dataclass(frozen=True)
class IdToken:
    """Um ID token Google obtido de outro jeito (ou uma função que o devolve), trocado pelo token da API."""

    token: str | TokenProvider = field(repr=False)


@dataclass(frozen=True)
class StaticToken:
    """Um token da própria API, obtido por fora, usado como está."""

    token: str | TokenProvider = field(repr=False)


Auth = GoogleAuth | IdToken | StaticToken


def _provider(value: str | TokenProvider) -> TokenProvider:
    if callable(value):
        return value
    return lambda: value


class TokenExchange:
    """Troca o ID token pelo token da API e o guarda até perto de vencer; pedidos juntos fazem uma troca só."""

    def __init__(
        self,
        id_token: TokenProvider,
        *,
        base_url: str,
        audience: str,
        http: urllib3.PoolManager,
        scopes: list[str] | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._id_token = id_token
        self._url = f"{base_url}{EXCHANGE_PATH}"
        self._audience = audience
        self._http = http
        self._scopes = scopes
        self._clock = clock
        self._lock = threading.Lock()
        self._cached: tuple[str, float] | None = None

    def token(self) -> str:
        with self._lock:
            if self._cached and self._cached[1] > self._clock():
                return self._cached[0]
            value, lifetime = self._exchange()
            margin = min(RENEWAL_MARGIN_SECONDS, lifetime / 2)
            self._cached = (value, self._clock() + lifetime - margin)
            return value

    def _exchange(self) -> tuple[str, float]:
        payload: dict[str, object] = {
            "grant_type": GRANT_TYPE,
            "subject_token_type": ID_TOKEN_TYPE,
            "subject_token": self._id_token(),
            "audience": self._audience,
        }
        if self._scopes:
            payload["scope"] = " ".join(self._scopes)
        try:
            response = self._http.request(
                "POST",
                self._url,
                body=json.dumps(payload),
                headers={"content-type": "application/json", "accept": "application/json"},
            )
        except urllib3.exceptions.HTTPError as error:
            raise AccountOpeningError("A troca de token não chegou à API.", kind="network") from error
        body = parse_object(response.data)
        token = body.get("access_token") if body else None
        if response.status >= 300 or not isinstance(token, str):
            code = body.get("error") if body else None
            raise AccountOpeningError(
                f"A troca de token falhou ({response.status}" + (f", {code})." if code else ")."),
                kind="auth",
                status=response.status,
                code=code if isinstance(code, str) else None,
                problem=body,
            )
        expires_in = body.get("expires_in") if body else None
        lifetime = float(expires_in) if isinstance(expires_in, (int, float)) else float(DEFAULT_EXPIRES_IN)
        return token, max(0.0, lifetime)


def google_id_token_provider(audience: str, http: urllib3.PoolManager) -> TokenProvider:
    """O ID token da conta de serviço do processo, pela biblioteca oficial do Google."""

    def provide() -> str:
        try:
            from google.auth.transport.urllib3 import Request  # noqa: PLC0415
            from google.oauth2 import id_token  # noqa: PLC0415
        except ImportError as error:
            raise AccountOpeningError(
                'Para usar GoogleAuth, instale o SDK com o extra "google" conforme o README.',
                kind="auth",
            ) from error
        try:
            return str(id_token.fetch_id_token(Request(http), audience))  # type: ignore[no-untyped-call]
        except Exception as error:
            raise AccountOpeningError(
                "Não foi possível obter o ID token da conta de serviço: rode com credenciais do Google.", kind="auth"
            ) from error

    return provide


def access_token_provider(
    auth: Auth,
    *,
    base_url: str,
    audience: str,
    http: urllib3.PoolManager,
    scopes: list[str] | None,
) -> TokenProvider:
    """O que cada chamada usa para obter o token da API, conforme a forma de autenticação escolhida."""
    if isinstance(auth, StaticToken):
        return _provider(auth.token)
    id_token = (
        _provider(auth.token)
        if isinstance(auth, IdToken)
        else google_id_token_provider(auth.audience or base_url, http)
    )
    exchange = TokenExchange(id_token, base_url=base_url, audience=audience, http=http, scopes=scopes)
    return exchange.token
