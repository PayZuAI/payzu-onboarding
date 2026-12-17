from __future__ import annotations

import threading
import time

import pytest
import urllib3
from conftest import Call, FakeApi, token_response

from payzu_onboarding import AccountOpeningError, IdToken, StaticToken, TokenExchange


def test_representacao_da_autenticacao_nao_mostra_credenciais() -> None:
    for auth in (IdToken("token-de-teste"), StaticToken("token-de-teste")):
        assert "token-de-teste" not in repr(auth)


def exchange_of(api: FakeApi, clock: list[float] | None = None, **options: object) -> TokenExchange:
    now = clock if clock is not None else [0.0]
    return TokenExchange(
        lambda: "id-token",
        base_url=api.url,
        audience="tenant-a",
        http=urllib3.PoolManager(retries=False),
        clock=lambda: now[0],
        **options,  # type: ignore[arg-type]
    )


def test_guarda_o_token_e_renova_um_minuto_antes_de_vencer(fake_api: FakeApi) -> None:
    issued = iter(["t1", "t2"])
    fake_api.respond = lambda call: (200, token_response(next(issued), expires_in=900))
    clock = [0.0]
    exchange = exchange_of(fake_api, clock)
    assert exchange.token() == "t1"
    clock[0] = 839.0
    assert exchange.token() == "t1"
    clock[0] = 841.0
    assert exchange.token() == "t2"
    assert len(fake_api.calls) == 2


def test_token_curto_renova_na_metade_da_vida(fake_api: FakeApi) -> None:
    issued = iter(["t1", "t2"])
    fake_api.respond = lambda call: (200, token_response(next(issued), expires_in=60))
    clock = [0.0]
    exchange = exchange_of(fake_api, clock)
    exchange.token()
    clock[0] = 31.0
    assert exchange.token() == "t2"


def test_pedidos_juntos_fazem_uma_troca_so(fake_api: FakeApi) -> None:
    def slow(call: Call) -> tuple[int, object]:
        time.sleep(0.2)
        return 200, token_response()

    fake_api.respond = slow
    exchange = exchange_of(fake_api)
    tokens: list[str] = []
    threads = [threading.Thread(target=lambda: tokens.append(exchange.token())) for _ in range(5)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert tokens == ["api-token"] * 5
    assert len(fake_api.calls) == 1


def test_escopos_vao_na_troca(fake_api: FakeApi) -> None:
    fake_api.respond = lambda call: (200, token_response())
    exchange_of(fake_api, scopes=["proposals:read", "proposals:write"]).token()
    body = fake_api.calls[0].body
    assert body["scope"] == "proposals:read proposals:write"
    assert "actor" not in body
    assert body["grant_type"] == "urn:ietf:params:oauth:grant-type:token-exchange"


def test_recusa_da_troca_vira_erro_de_autenticacao(fake_api: FakeApi) -> None:
    fake_api.respond = lambda call: (400, {"error": "invalid_grant", "error_description": "sem grant"})
    with pytest.raises(AccountOpeningError) as raised:
        exchange_of(fake_api).token()
    assert (raised.value.kind, raised.value.status, raised.value.code) == ("auth", 400, "invalid_grant")
