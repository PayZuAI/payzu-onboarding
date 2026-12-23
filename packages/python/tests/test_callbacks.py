from __future__ import annotations

import json
from typing import Any

import pytest
from conftest import FACE, SUMMARY

from payzu_onboarding import AccountOpeningError, UnknownCallback, sign_callback, verify_callback
from payzu_onboarding.generated.models import (
    CallbackFaceAuthenticationUpdated,
    CallbackProposalDecided,
    CallbackProposalKycRevoked,
    CallbackProposalWaitingData,
)

SECRET = "segredo-do-tenant"
NOW = 1_760_000_000
TIMESTAMP = str(NOW - 2)
BODY: dict[str, Any] = {
    "id": "cb_1",
    "event": "proposal.decided",
    "occurredAt": "2026-10-09T11:59:58.000Z",
    "attempt": 1,
    "proposal": SUMMARY,
    "data": {"status": "APPROVED"},
}


def verify(body: dict[str, Any] | str | bytes, *, timestamp: str = TIMESTAMP, signature: str | None = None) -> object:
    raw = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body)).encode()
    headers = {
        "X-Callback-Signature": signature or sign_callback(SECRET, timestamp, raw),
        "X-Callback-Timestamp": timestamp,
    }
    return verify_callback(headers=headers, body=raw, secret=SECRET, now=NOW)


def test_aceita_a_entrega_assinada_e_devolve_o_evento_no_tipo_dele() -> None:
    event = verify(BODY)
    assert isinstance(event, CallbackProposalDecided)
    assert event.data.status == "APPROVED"
    assert event.proposal.id == "prop_1"


def test_aceita_o_resultado_da_autenticacao_facial_que_nao_tem_proposta() -> None:
    updated = {
        "id": "cb_2",
        "event": "face_authentication.updated",
        "occurredAt": "2026-10-09T11:59:58.000Z",
        "attempt": 1,
        "face_authentication": FACE,
        "data": {"status": "approved", "rejection_reason": None},
    }
    event = verify(updated)
    assert isinstance(event, CallbackFaceAuthenticationUpdated)
    assert (event.face_authentication.external_id, event.data.status) == ("login-1", "approved")
    malformed: list[dict[str, Any]] = [
        {**updated, "face_authentication": None, "proposal": SUMMARY},
        {**updated, "face_authentication": {**FACE, "external_id": None}},
        {**updated, "data": {"rejection_reason": None}},
    ]
    for body in malformed:
        with pytest.raises(AccountOpeningError, match="fora do formato"):
            verify(body)


def test_recusa_assinatura_que_nao_confere_ou_ausente() -> None:
    with pytest.raises(AccountOpeningError, match="não confere"):
        verify(BODY, signature="sha256=" + "0" * 64)
    with pytest.raises(AccountOpeningError, match="sem assinatura"):
        verify_callback(headers={"X-Callback-Timestamp": TIMESTAMP}, body=b"{}", secret=SECRET, now=NOW)


def test_segredo_vazio_e_recusa_tipada() -> None:
    raw = json.dumps(BODY)
    headers = {"X-Callback-Signature": sign_callback("", TIMESTAMP, raw), "X-Callback-Timestamp": TIMESTAMP}
    with pytest.raises(AccountOpeningError, match="segredo"):
        verify_callback(headers=headers, body=raw, secret="", now=NOW)


def test_recusa_timestamp_fora_da_janela() -> None:
    with pytest.raises(AccountOpeningError, match="fora da janela"):
        verify(BODY, timestamp=str(NOW - 301))


def test_timestamp_com_digito_que_nao_e_ascii_e_recusa_e_nao_excecao_crua() -> None:
    with pytest.raises(AccountOpeningError, match="fora da janela"):
        verify(BODY, timestamp="²")


def test_recusa_corpo_assinado_fora_do_formato_do_evento() -> None:
    malformed: list[dict[str, Any] | str | bytes] = [
        {**BODY, "data": {}},
        {**BODY, "event": "proposal.kyc_revoked", "data": {"reasons": "Documento ilegível"}},
        {**BODY, "event": "proposal.renamed", "id": 1},
        {**BODY, "event": "proposal.renamed", "attempt": "1"},
        {**BODY, "event": "proposal.renamed", "proposal": {}},
        {**BODY, "event": "proposal.renamed", "data": []},
        {**BODY, "event": 7},
        {**BODY, "event": []},
        {**BODY, "event": {}},
        "texto",
        "{não é json",
        "[]",
        "1",
        b"\xff\xfe",
    ]
    for body in malformed:
        with pytest.raises(AccountOpeningError) as raised:
            verify(body)
        assert raised.value.kind == "invalid_request"


def test_recusa_motivo_sem_codigo_ou_com_descricao_fora_do_tipo_e_etapa_que_nao_e_texto() -> None:
    def waiting_data(reasons: list[Any], steps: list[Any] | None = None) -> dict[str, Any]:
        data = {"status": "WAITING_DATA", "reasons": reasons, "steps": ["DOCUMENTS"] if steps is None else steps}
        return {**BODY, "event": "proposal.waiting_data", "data": data}

    def revoked(reasons: list[Any]) -> dict[str, Any]:
        return {**BODY, "event": "proposal.kyc_revoked", "data": {"reasons": reasons}}

    reasons = [{"code": "50", "description": None}]
    assert isinstance(verify(waiting_data(reasons)), CallbackProposalWaitingData)
    assert isinstance(verify(revoked(reasons)), CallbackProposalKycRevoked)
    bad_reasons: list[Any] = [
        None,
        "50",
        {},
        {"description": "Documento ilegível"},
        {"code": 50, "description": "Documento ilegível"},
        {"code": None, "description": "Documento ilegível"},
        {"code": "50"},
        {"code": "50", "description": 5},
    ]
    malformed = [body for reason in bad_reasons for body in (waiting_data([reason]), revoked([reason]))]
    for body in [*malformed, waiting_data([], [1]), waiting_data([], [None])]:
        with pytest.raises(AccountOpeningError, match="fora do formato"):
            verify(body)


def test_aceita_evento_que_esta_versao_nao_conhece_com_data_como_chegou() -> None:
    data = {"status": "WHATEVER", "nested": {"value": 1}}
    event = verify({**BODY, "event": "proposal.renamed", "data": data})
    assert isinstance(event, UnknownCallback)
    assert (event.id, event.event, event.attempt, event.data) == ("cb_1", "proposal.renamed", 1, data)
    assert event.proposal["id"] == "prop_1"


def test_evento_desconhecido_com_assinatura_errada_e_recusado() -> None:
    with pytest.raises(AccountOpeningError, match="não confere"):
        verify({**BODY, "event": "proposal.renamed"}, signature="sha256=" + "0" * 64)


def test_evento_desconhecido_so_passa_com_occurred_at_em_data_e_hora_rfc_3339() -> None:
    renamed = {**BODY, "event": "proposal.renamed"}
    for occurred_at in ("2026-10-09T11:59:58Z", "2026-10-09T08:59:58.123456-03:00"):
        event = verify({**renamed, "occurredAt": occurred_at})
        assert isinstance(event, UnknownCallback)
        assert event.occurred_at == occurred_at
    malformed = ("invalido", "", "2026-10-09", "2026-10-09 11:59:58", "1760000000", "2026-13-45T25:61:61Z")
    for occurred_at in malformed:
        with pytest.raises(AccountOpeningError) as raised:
            verify({**renamed, "occurredAt": occurred_at})
        assert raised.value.kind == "invalid_request"
