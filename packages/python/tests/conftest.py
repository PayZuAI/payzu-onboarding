from __future__ import annotations

import json
import threading
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import pytest


@dataclass
class Call:
    method: str
    path: str
    headers: dict[str, str]
    body: Any


Responder = Callable[[Call], tuple[int, Any]]


@dataclass
class FakeApi:
    """A API de mentira: responde pela função `respond` e guarda cada chamada."""

    url: str
    calls: list[Call] = field(default_factory=list)
    respond: Responder = lambda call: (200, {})


@pytest.fixture
def fake_api() -> Iterator[FakeApi]:
    state = FakeApi(url="")

    class Handler(BaseHTTPRequestHandler):
        def _handle(self) -> None:
            length = int(self.headers.get("content-length") or 0)
            raw = self.rfile.read(length) if length else b""
            call = Call(
                self.command,
                self.path,
                {k.lower(): v for k, v in self.headers.items()},
                json.loads(raw) if raw else None,
            )
            state.calls.append(call)
            status, body = state.respond(call)
            payload = b"" if status == 204 else json.dumps(body).encode()
            self.send_response(status)
            self.send_header("content-type", "application/problem+json" if status >= 400 else "application/json")
            self.send_header("content-length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        do_GET = do_POST = do_PUT = do_DELETE = _handle

        def log_message(self, *_: Any) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    state.url = f"http://127.0.0.1:{server.server_address[1]}"
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield state
    server.shutdown()
    server.server_close()


def token_response(token: str = "api-token", expires_in: int = 900) -> dict[str, Any]:
    return {
        "access_token": token,
        "issued_token_type": "urn:ietf:params:oauth:token-type:access_token",
        "token_type": "Bearer",
        "expires_in": expires_in,
        "scope": "proposals:read proposals:write",
    }


SUMMARY: dict[str, Any] = {
    "id": "prop_1",
    "clientCode": "erp:1",
    "type": "COMPANY",
    "taxId": "12345678000195",
    "contact": "5511999990000",
    "status": "IN_ANALYSIS",
    "delivery": "LINK",
    "expiresAt": "2026-10-23T18:40:12.000Z",
    "submittedAt": "2026-10-16T18:51:03.000Z",
    "decidedAt": None,
    "version": 3,
    "createdAt": "2026-10-16T18:40:12.000Z",
    "updatedAt": "2026-10-16T18:52:41.000Z",
}

DOMAIN: dict[str, Any] = {
    "active": None,
    "pending": {
        "host": "conta.loja.exemplo",
        "status": "pending_dns",
        "problem": "cname_not_found",
        "record": {"type": "CNAME", "name": "conta.loja.exemplo", "value": "4f1c.dominios.exemplo"},
        "requested_at": "2026-12-22T14:00:00.000Z",
        "last_checked_at": None,
    },
}

FACE: dict[str, Any] = {
    "id": "face_1",
    "external_id": "login-1",
    "status": "approved",
    "tax_id": "52998224725",
    "rejection_reason": None,
    "finished_at": "2026-12-16T14:02:41.000Z",
}

DETAIL: dict[str, Any] = {
    **SUMMARY,
    "metadata": {"erpCustomerId": "4471"},
    "contactVerifiedAt": "2026-10-16T18:40:12.000Z",
    "steps": [
        {
            "step": "TERMS",
            "type": "TERMS",
            "position": 4,
            "status": "DONE",
            "reasonCodes": [],
            "startedAt": "2026-10-16T18:40:12.000Z",
            "completedAt": "2026-10-16T18:51:03.000Z",
        }
    ],
    "documents": [],
}

JOURNEY: dict[str, Any] = {
    "proposalId": "prop_1",
    "status": "IN_ANALYSIS",
    "currentStep": None,
    "steps": [
        {
            "step": "TERMS",
            "type": "TERMS",
            "position": 4,
            "status": "DONE",
            "startedAt": "2026-10-16T18:40:12.000Z",
            "completedAt": "2026-10-16T18:51:03.000Z",
        }
    ],
}
