"""Verifica os callbacks que a API manda ao seu backend: assinatura, janela de tempo e formato de cada evento."""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import time
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from .errors import AccountOpeningError
from .generated.models.callback_account_opening_delivered import CallbackAccountOpeningDelivered
from .generated.models.callback_envelope import CallbackEnvelope
from .generated.models.callback_face_authentication_updated import CallbackFaceAuthenticationUpdated
from .generated.models.callback_proposal_closed import CallbackProposalClosed
from .generated.models.callback_proposal_decided import CallbackProposalDecided
from .generated.models.callback_proposal_kyc_revoked import CallbackProposalKycRevoked
from .generated.models.callback_proposal_submitted import CallbackProposalSubmitted
from .generated.models.callback_proposal_waiting_data import CallbackProposalWaitingData

CALLBACK_SIGNATURE_HEADER = "x-callback-signature"
CALLBACK_TIMESTAMP_HEADER = "x-callback-timestamp"
CALLBACK_EVENT_HEADER = "x-callback-event"
CALLBACK_ID_HEADER = "x-callback-id"
DEFAULT_TOLERANCE_SECONDS = 300
SIGNATURE_PREFIX = "sha256="
MALFORMED = "Corpo do callback fora do formato."
# The contract's format for `occurredAt`: an RFC 3339 date and time.
DATE_TIME = re.compile(
    r"\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])"
    r"T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)",
    re.ASCII,
)

# O corpo de uma entrega, já no tipo do evento: `isinstance` estreita `data`.
CallbackEvent = (
    CallbackProposalSubmitted
    | CallbackProposalWaitingData
    | CallbackProposalDecided
    | CallbackProposalKycRevoked
    | CallbackProposalClosed
    | CallbackAccountOpeningDelivered
    | CallbackFaceAuthenticationUpdated
)
KNOWN_EVENTS = frozenset(
    {
        "proposal.submitted",
        "proposal.waiting_data",
        "proposal.decided",
        "proposal.kyc_revoked",
        "proposal.closed",
        "account_opening.delivered",
        "face_authentication.updated",
    }
)


@dataclass(frozen=True)
class UnknownCallback:
    """Evento que esta versão ainda não conhece (eventos novos podem chegar a qualquer momento): assinatura e envelope
    conferidos, `event` como chegou e `data` sem tipo. Ignore-o e responda 2xx."""

    id: str
    event: str
    occurred_at: str
    attempt: int
    proposal: dict[str, Any]
    data: dict[str, Any]


def _unknown_of(envelope: dict[str, Any]) -> UnknownCallback | None:
    """The envelope of an event this version does not know, checked as for any other; None when it does not keep it."""
    id_, event, occurred_at = envelope.get("id"), envelope.get("event"), envelope.get("occurredAt")
    attempt, proposal, data = envelope.get("attempt"), envelope.get("proposal"), envelope.get("data")
    if not (isinstance(id_, str) and isinstance(event, str) and isinstance(occurred_at, str)):
        return None
    # The generated models parse the date and time of a known event; the unknown one is held to the format too.
    if not DATE_TIME.fullmatch(occurred_at):
        return None
    if not isinstance(attempt, int) or isinstance(attempt, bool):
        return None
    if not isinstance(proposal, dict) or not isinstance(proposal.get("id"), str) or not isinstance(data, dict):
        return None
    return UnknownCallback(id_, event, occurred_at, attempt, proposal, data)


def sign_callback(secret: str, timestamp: str, body: str | bytes) -> str:
    """`sha256=` + HMAC-SHA256 de `<timestamp>.<corpo>`: o que a API manda em `X-Callback-Signature`."""
    raw = body.encode() if isinstance(body, str) else body
    digest = hmac.new(secret.encode(), timestamp.encode() + b"." + raw, hashlib.sha256).hexdigest()
    return SIGNATURE_PREFIX + digest


def _header(headers: Mapping[str, str | list[str] | None], name: str) -> str | None:
    for key, value in headers.items():
        if key.lower() == name:
            first = value[0] if isinstance(value, list) and value else value
            return first if isinstance(first, str) else None
    return None


def verify_callback(
    *,
    headers: Mapping[str, str | list[str] | None],
    body: str | bytes,
    secret: str,
    tolerance_seconds: int = DEFAULT_TOLERANCE_SECONDS,
    now: float | None = None,
) -> CallbackEvent | UnknownCallback:
    """Confere a assinatura sobre o corpo cru (antes de qualquer parse), recusa timestamp fora da janela e devolve o
    evento no tipo dele; o que esta versão não conhece volta como `UnknownCallback`. Qualquer recusa é
    `AccountOpeningError` com `kind="invalid_request"`."""
    if not secret:
        raise AccountOpeningError("Informe o segredo do callback.", kind="invalid_request")
    timestamp = _header(headers, CALLBACK_TIMESTAMP_HEADER)
    signature = _header(headers, CALLBACK_SIGNATURE_HEADER)
    if not timestamp or not signature:
        raise AccountOpeningError("Callback sem assinatura ou sem timestamp.", kind="invalid_request")
    issued = int(timestamp) if timestamp.isascii() and timestamp.isdigit() else None
    current = int(now if now is not None else time.time())
    if issued is None or abs(current - issued) > tolerance_seconds:
        raise AccountOpeningError("Callback com timestamp fora da janela aceita.", kind="invalid_request")
    if not hmac.compare_digest(sign_callback(secret, timestamp, body).encode(), signature.encode()):
        raise AccountOpeningError("Assinatura do callback não confere.", kind="invalid_request")
    try:
        text = body.decode() if isinstance(body, bytes) else body
        parsed = json.loads(text)
        name = parsed.get("event") if isinstance(parsed, dict) else None
        # A list or an object in `event` cannot even be looked up in the set; the envelope check refuses it.
        if isinstance(parsed, dict) and not (isinstance(name, str) and name in KNOWN_EVENTS):
            event: CallbackEvent | UnknownCallback | None = _unknown_of(parsed)
        else:
            event = CallbackEnvelope.from_json(text).actual_instance if isinstance(parsed, dict) else None
    except ValueError as error:
        raise AccountOpeningError(MALFORMED, kind="invalid_request") from error
    # The generated model fills a missing description with None; the contract requires it, null when there is none.
    if isinstance(event, CallbackProposalWaitingData | CallbackProposalKycRevoked) and not all(
        "description" in reason for reason in parsed["data"]["reasons"]
    ):
        event = None
    if event is None:
        raise AccountOpeningError(MALFORMED, kind="invalid_request")
    return event
