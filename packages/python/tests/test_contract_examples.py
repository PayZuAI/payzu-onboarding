from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from payzu_onboarding.generated import models

# O contrato ao lado do pacote: o do serviço aqui, o `openapi.json` da raiz no repositório de distribuição.
HERE = Path(__file__).resolve()
CONTRACT = next(
    path for path in (HERE.parents[4] / "docs/api/openapi.sdk.json", HERE.parents[3] / "openapi.json") if path.is_file()
)


def _examples() -> list[tuple[str, str, dict[str, Any]]]:
    contract = json.loads(CONTRACT.read_text())
    found = []
    for operations in contract["paths"].values():
        for operation in operations.values():
            for status, response in operation.get("responses", {}).items():
                content = response.get("content", {}).get("application/json", {})
                ref = content.get("schema", {}).get("$ref")
                if status.startswith("2") and ref and isinstance(content.get("example"), dict):
                    found.append((f"{operation['operationId']} {status}", ref.split("/")[-1], content["example"]))
    return found


EXAMPLES = _examples()


def test_o_contrato_tem_exemplos_de_resposta() -> None:
    assert EXAMPLES


@pytest.mark.parametrize(
    ("schema", "example"), [(schema, example) for _, schema, example in EXAMPLES], ids=[name for name, _, _ in EXAMPLES]
)
def test_exemplo_de_resposta_do_contrato_vira_o_modelo_do_sdk(schema: str, example: dict[str, Any]) -> None:
    assert getattr(models, schema).from_dict(example) is not None
