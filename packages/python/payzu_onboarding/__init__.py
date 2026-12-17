"""SDK de backend da abertura de conta PayZu."""

from ._version import __version__
from .auth import Auth, GoogleAuth, IdToken, StaticToken, TokenExchange, TokenProvider
from .callbacks import (
    CALLBACK_EVENT_HEADER,
    CALLBACK_ID_HEADER,
    CALLBACK_SIGNATURE_HEADER,
    CALLBACK_TIMESTAMP_HEADER,
    CallbackEvent,
    UnknownCallback,
    sign_callback,
    verify_callback,
)
from .client import AccountOpening
from .errors import AccountOpeningError

__all__ = [
    "CALLBACK_EVENT_HEADER",
    "CALLBACK_ID_HEADER",
    "CALLBACK_SIGNATURE_HEADER",
    "CALLBACK_TIMESTAMP_HEADER",
    "AccountOpening",
    "AccountOpeningError",
    "Auth",
    "CallbackEvent",
    "GoogleAuth",
    "IdToken",
    "StaticToken",
    "TokenExchange",
    "TokenProvider",
    "UnknownCallback",
    "__version__",
    "sign_callback",
    "verify_callback",
]
