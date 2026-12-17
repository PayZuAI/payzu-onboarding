"""O erro único do SDK: toda recusa da API, da troca de token ou da rede chega como `AccountOpeningError`."""

from __future__ import annotations

import json
from typing import Any, Literal

ErrorKind = Literal["api", "auth", "network", "invalid_request"]


class AccountOpeningError(Exception):
    """Decida por `code` (estável, em snake_case), nunca pela mensagem. `problem` é o corpo como a API mandou."""

    def __init__(
        self,
        message: str,
        *,
        kind: ErrorKind,
        status: int | None = None,
        code: str | None = None,
        request_id: str | None = None,
        problem: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.kind: ErrorKind = kind
        self.status = status
        self.code = code
        self.request_id = request_id
        self.problem = problem

    @classmethod
    def from_problem(cls, status: int, body: str | bytes | None) -> AccountOpeningError:
        problem = parse_object(body)
        code = problem.get("code") if problem else None
        detail = problem.get("detail") if problem else None
        request_id = problem.get("requestId") if problem else None
        message = detail if isinstance(detail, str) else f"A API respondeu {status}" + (f" ({code})." if code else ".")
        return cls(
            message,
            kind="api",
            status=status,
            code=code if isinstance(code, str) else None,
            request_id=request_id if isinstance(request_id, str) else None,
            problem=problem,
        )

    def __repr__(self) -> str:
        return f"AccountOpeningError(kind={self.kind!r}, status={self.status!r}, code={self.code!r})"


def parse_object(body: str | bytes | None) -> dict[str, Any] | None:
    """O corpo como objeto JSON, ou `None` quando não é um."""
    if not body:
        return None
    try:
        parsed = json.loads(body)
    except (ValueError, UnicodeDecodeError):
        return None
    return parsed if isinstance(parsed, dict) else None
