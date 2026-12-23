"""O cliente da API de abertura de conta."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit

import urllib3

from .auth import Auth, TokenProvider, access_token_provider
from .errors import AccountOpeningError
from .generated.api_client import ApiClient
from .generated.configuration import AuthSettings, Configuration
from .resources import FaceAuthenticationsResource, ProposalsResource, SettingsResource

DEFAULT_TIMEOUT_SECONDS = 30.0


class _TokenConfiguration(Configuration):
    """A configuração do cliente gerado, com o token pedido a cada chamada (renovado quando vence)."""

    def __init__(self, host: str, token: TokenProvider) -> None:
        super().__init__(host=host)
        self._token = token

    def auth_settings(self) -> AuthSettings:
        return {
            "oauth": {
                "type": "bearer",
                "in": "header",
                "format": "JWT",
                "key": "Authorization",
                "value": f"Bearer {self._token()}",
            }
        }


LOOPBACK = frozenset({"localhost", "127.0.0.1", "::1"})


def _is_secure_destination(url: str) -> bool:
    """O destino pode levar o ID token e o token da API: só https, e http apenas no próprio computador."""
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return bool(parts.hostname) and (parts.scheme == "https" or (parts.scheme == "http" and parts.hostname in LOOPBACK))


def _ensure_secure_url(url: str) -> str:
    if not _is_secure_destination(url):
        raise AccountOpeningError("base_url precisa ser https (http só em localhost).", kind="invalid_request")
    return url


class _GuardedApiClient(ApiClient):
    """Confere o destino de cada pedido: `api` deixa trocar o host depois da criação do cliente."""

    def call_api(self, method: str, url: str, *args: Any, **kwargs: Any) -> Any:  # noqa: ANN401
        return super().call_api(method, _ensure_secure_url(url), *args, **kwargs)


def _required(value: str, name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise AccountOpeningError(f"Informe {name} ao criar o cliente.", kind="invalid_request")
    return value


class AccountOpening:
    """Crie uma vez por processo com o tenant e as credenciais; todos os recursos dividem o mesmo token."""

    def __init__(
        self,
        base_url: str,
        audience: str,
        auth: Auth,
        *,
        scopes: list[str] | None = None,
        timeout: float = DEFAULT_TIMEOUT_SECONDS,
    ) -> None:
        host = _ensure_secure_url(_required(base_url, "base_url").rstrip("/"))
        http = urllib3.PoolManager(timeout=urllib3.Timeout(total=timeout), retries=False)
        self.token: TokenProvider = access_token_provider(
            auth, base_url=host, audience=_required(audience, "audience"), http=http, scopes=scopes
        )
        self.api: ApiClient = _GuardedApiClient(_TokenConfiguration(host, self.token))
        self.proposals = ProposalsResource(self.api, timeout)
        self.face_authentications = FaceAuthenticationsResource(self.api, timeout)
        self.settings = SettingsResource(self.api, timeout)
