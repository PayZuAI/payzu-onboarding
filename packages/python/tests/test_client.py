from __future__ import annotations

import traceback
from datetime import datetime, timedelta, timezone

import pytest
from conftest import DETAIL, DOMAIN, FACE, JOURNEY, SUMMARY, Call, FakeApi, token_response

from payzu_onboarding import AccountOpening, AccountOpeningError, IdToken, StaticToken
from payzu_onboarding.generated.models import CreateProposalRequest


def client_of(api: FakeApi) -> AccountOpening:
    return AccountOpening(base_url=api.url + "/", audience="tenant-a", auth=StaticToken("api-token"))


def test_monta_rota_query_e_bearer_das_leituras(fake_api: FakeApi) -> None:
    def respond(call: Call) -> tuple[int, object]:
        if call.path.startswith("/v1/proposals?"):
            return 200, {"items": [SUMMARY], "nextCursor": None}
        if call.path.startswith("/v1/proposals/lookup"):
            return 200, DETAIL
        if call.path.endswith("/journey"):
            return 200, JOURNEY
        return 200, {"proposalId": "prop_1", "files": []}

    fake_api.respond = respond
    client = client_of(fake_api)
    by_id = client.proposals.get(id="prop/1")
    client.proposals.get(client_code="hub:1")
    client.proposals.get(tax_id="123.456.789-09")
    page = client.proposals.list(status=["IN_ANALYSIS", "WAITING_DATA"], limit=10, cursor="cur_2")
    journey = client.proposals.journey("prop_1")
    client.proposals.files("prop_1")
    assert (by_id.id, by_id.steps[0].step, by_id.documents) == ("prop_1", "TERMS", [])
    assert page.items[0].id == "prop_1"
    assert page.items[0].status == "IN_ANALYSIS"
    assert (journey.proposal_id, journey.current_step, journey.steps[0].position) == ("prop_1", None, 4)
    assert [f"{call.method} {call.path}" for call in fake_api.calls] == [
        "GET /v1/proposals/lookup?id=prop/1",
        "GET /v1/proposals/lookup?clientCode=hub%3A1",
        "POST /v1/proposals/lookup",
        "GET /v1/proposals?limit=10&cursor=cur_2&status=IN_ANALYSIS&status=WAITING_DATA",
        "GET /v1/proposals/prop_1/journey",
        "GET /v1/proposals/prop_1/files",
    ]
    assert fake_api.calls[0].body is None
    assert fake_api.calls[1].body is None
    assert fake_api.calls[2].body == {"taxId": "123.456.789-09"}
    assert fake_api.calls[2].headers["content-type"] == "application/json"
    assert all(call.headers["authorization"] == "Bearer api-token" for call in fake_api.calls)
    assert fake_api.calls[0].headers["user-agent"].startswith("payzu-onboarding-python/")


def test_autenticacao_facial_cria_lista_com_filtros_e_consulta_por_id(fake_api: FakeApi) -> None:
    capture_url = "https://verificacao.cliente.com.br/embed/k3N9xQ2vL7bT5wR8?h=app&s=y"
    created_answer = {
        "id": "face_1",
        "external_id": "login-1",
        "status": "pending",
        "capture_url": capture_url,
        "expires_at": "2026-12-16T14:15:00.000Z",
    }

    def respond(call: Call) -> tuple[int, object]:
        if call.method == "POST":
            return 201, created_answer
        return 200, {"items": [], "next_cursor": "c_2"} if "?" in call.path else FACE

    fake_api.respond = respond
    faces = client_of(fake_api).face_authentications
    request = {
        "external_id": "login-1",
        "tax_id": "52998224725",
        "embed": {"host": "app", "return_url": "meuapp://face"},
    }
    created = faces.create(request)
    page = faces.list(
        status="approved",
        created_from=datetime(2026, 12, 16, tzinfo=timezone(timedelta(hours=-3))),
        created_to=datetime(2026, 12, 17, tzinfo=timezone.utc),
        limit=10,
    )
    face = faces.get("face_1")
    assert (created.capture_url, created.status) == (capture_url, "pending")
    assert page.next_cursor == "c_2"
    assert (face.external_id, face.status, face.tax_id) == ("login-1", "approved", "52998224725")
    assert fake_api.calls[0].body == request
    assert [f"{call.method} {call.path}" for call in fake_api.calls] == [
        "POST /v1/face/authentications",
        "GET /v1/face/authentications?status=approved&created_from=2026-12-16T00%3A00%3A00-03%3A00"
        "&created_to=2026-12-17T00%3A00%3A00%2B00%3A00&limit=10",
        "GET /v1/face/authentications/face_1",
    ]
    with pytest.raises(AccountOpeningError, match=r"campo desconhecido 'embed\.returnUrl'"):
        faces.create({**request, "embed": {"host": "app", "returnUrl": "meuapp://face"}})


def test_consulta_recusada_mantem_documento_fora_da_url(fake_api: FakeApi) -> None:
    fake_api.respond = lambda call: (404, {"code": "proposal_not_found"})
    document = "12345678000195"
    with pytest.raises(AccountOpeningError) as raised:
        client_of(fake_api).proposals.get(tax_id=document)
    assert (raised.value.status, raised.value.code) == (404, "proposal_not_found")
    assert document not in str(raised.value)
    (call,) = fake_api.calls
    assert (call.method, call.path, call.body) == ("POST", "/v1/proposals/lookup", {"taxId": document})


def test_erro_de_validacao_nao_exibe_documento_no_traceback(fake_api: FakeApi) -> None:
    document = "1234567890"
    with pytest.raises(AccountOpeningError) as raised:
        client_of(fake_api).proposals.get(tax_id=document)
    assert raised.value.kind == "invalid_request"
    assert document not in "".join(traceback.format_exception(raised.value))
    assert fake_api.calls == []


def test_consulta_por_um_so_identificador_nenhum_ou_mais_de_um_nem_chega_a_api(fake_api: FakeApi) -> None:
    proposals = client_of(fake_api).proposals
    lookups: list[dict[str, str]] = [
        {},
        {"id": ""},
        {"client_code": " "},
        {"tax_id": "\t"},
        {"id": "prop_1", "tax_id": "12345678909"},
        {"client_code": "a", "tax_id": "b", "id": "c"},
    ]
    for lookup in lookups:
        with pytest.raises(AccountOpeningError) as raised:
            proposals.get(**lookup)
        assert raised.value.kind == "invalid_request"
        assert str(raised.value) == "Informe só um entre id, clientCode e taxId."
    assert fake_api.calls == []


def test_busca_e_filtros_antigos_da_lista_sairam(fake_api: FakeApi) -> None:
    proposals = client_of(fake_api).proposals
    assert not hasattr(proposals, "search")
    for removed in ["type", "client_code", "created_from", "created_to"]:
        with pytest.raises(TypeError):
            proposals.list(**{removed: "x"})  # type: ignore[arg-type]
    with pytest.raises(TypeError):
        proposals.get("prop_1")  # type: ignore[call-arg]
    assert fake_api.calls == []


def test_corpo_em_dict_sai_no_formato_do_contrato(fake_api: FakeApi) -> None:
    fake_api.respond = lambda call: (
        201,
        {**SUMMARY, "status": "CREATED", "journeyUrl": "https://p/k3N9xQ2vL7", "embedUrl": None},
    )
    created = client_of(fake_api).proposals.create(
        {
            "clientCode": "erp:1",
            "type": "COMPANY",
            "taxId": "12345678000195",
            "callbackUrl": "https://erp.exemplo.com.br/callbacks",
            "prefill": {"terms": {"accepted": True}},
        }
    )
    assert created.journey_url == "https://p/k3N9xQ2vL7"
    assert created.embed_url is None
    assert created.delivery == "LINK"
    body = fake_api.calls[0].body
    assert body["clientCode"] == "erp:1"
    assert body["callbackUrl"] == "https://erp.exemplo.com.br/callbacks"
    assert body["prefill"] == {"terms": {"accepted": True}}


def test_jornada_embutida_cadastro_criacao_e_link_novo(fake_api: FakeApi) -> None:
    embed_url = "https://p/embed/t?o=https%3A%2F%2Ferp.exemplo.com.br&s=y"
    settings = {"allowedOrigins": ["https://erp.exemplo.com.br"], "returnUrls": ["meuapp://abertura"]}
    embedded = {**SUMMARY, "status": "CREATED", "delivery": "EMBEDDED", "journeyUrl": None, "embedUrl": embed_url}

    def respond(call: Call) -> tuple[int, object]:
        return (200, settings) if call.path == "/v1/settings/embed" else (200, embedded)

    fake_api.respond = respond
    client = client_of(fake_api)
    saved = client.settings.update_embed(settings)
    read = client.settings.embed()
    created = client.proposals.create(
        {
            "clientCode": "erp:2",
            "type": "COMPANY",
            "taxId": "12345678000195",
            "embed": {"origin": "https://erp.exemplo.com.br"},
        }
    )
    moved = client.proposals.issue_link("prop_1", {"embed": {"host": "app", "returnUrl": "meuapp://abertura"}})
    assert saved.allowed_origins == read.allowed_origins == ["https://erp.exemplo.com.br"]
    assert (created.delivery, created.journey_url, created.embed_url) == ("EMBEDDED", None, embed_url)
    assert moved.embed_url == embed_url
    assert [f"{call.method} {call.path}" for call in fake_api.calls] == [
        "PUT /v1/settings/embed",
        "GET /v1/settings/embed",
        "POST /v1/proposals",
        "POST /v1/proposals/prop_1/actions/issue-link",
    ]
    assert fake_api.calls[0].body == settings
    assert fake_api.calls[2].body["embed"] == {"origin": "https://erp.exemplo.com.br"}
    assert "journey" not in fake_api.calls[2].body
    assert fake_api.calls[3].body == {"embed": {"host": "app", "returnUrl": "meuapp://abertura"}}


def test_dominio_proprio_pede_le_e_remove(fake_api: FakeApi) -> None:
    fake_api.respond = lambda call: (204, None) if call.method == "DELETE" else (200, DOMAIN)
    settings = client_of(fake_api).settings
    asked = settings.update_domain({"host": "conta.loja.exemplo"})
    read = settings.domain()
    settings.delete_domain()
    assert asked.active is None
    assert read.pending is not None
    assert (read.pending.status, read.pending.record.value) == ("pending_dns", "4f1c.dominios.exemplo")
    assert [f"{call.method} {call.path}" for call in fake_api.calls] == [
        "PUT /v1/settings/domain",
        "GET /v1/settings/domain",
        "DELETE /v1/settings/domain",
    ]
    assert fake_api.calls[0].body == {"host": "conta.loja.exemplo"}


def test_corpo_fora_do_contrato_e_recusado_sem_ir_a_api(fake_api: FakeApi) -> None:
    with pytest.raises(AccountOpeningError) as raised:
        client_of(fake_api).proposals.create({"clientCode": "erp:1"})
    assert raised.value.kind == "invalid_request"
    assert fake_api.calls == []


def test_campo_desconhecido_e_recusado_com_o_caminho_sem_ir_a_api(fake_api: FakeApi) -> None:
    base = {"clientCode": "erp:1", "type": "PERSON", "taxId": "52998224725"}
    member = {"taxId": "52998224725", "name": "Ana Lima", "role": "ADMIN", "nome": "x"}
    cases = {
        "clientcode": {**base, "clientcode": "erp:1"},
        "prefill.terms.aceito": {**base, "prefill": {"terms": {"accepted": True, "aceito": True}}},
        "prefill.members.members[0].nome": {**base, "prefill": {"members": {"members": [member]}}},
    }
    for path, body in cases.items():
        with pytest.raises(AccountOpeningError) as raised:
            client_of(fake_api).proposals.create(body)
        assert raised.value.kind == "invalid_request"
        assert f"'{path}'" in str(raised.value)
    assert fake_api.calls == []


def test_argumento_fora_do_contrato_e_recusado_sem_ir_a_api(fake_api: FakeApi) -> None:
    with pytest.raises(AccountOpeningError) as raised:
        client_of(fake_api).proposals.get(id=123)  # type: ignore[arg-type]
    assert raised.value.kind == "invalid_request"
    assert fake_api.calls == []


def test_resposta_de_sucesso_fora_do_contrato_vira_erro_da_api(fake_api: FakeApi) -> None:
    fake_api.respond = lambda call: (200, {"inesperado": True})
    with pytest.raises(AccountOpeningError) as raised:
        client_of(fake_api).proposals.get(id="prop_1")
    assert raised.value.kind == "api"
    assert len(fake_api.calls) == 1


def test_modelo_aceita_o_nome_python_e_o_nome_do_contrato() -> None:
    by_name = CreateProposalRequest(client_code="erp:1", type="PERSON", tax_id="52998224725")
    by_alias = CreateProposalRequest.from_dict({"clientCode": "erp:1", "type": "PERSON", "taxId": "52998224725"})
    assert by_name == by_alias


def test_problem_details_vira_erro_com_codigo(fake_api: FakeApi) -> None:
    fake_api.respond = lambda call: (
        410,
        {
            "type": "about:blank",
            "title": "proposal_expired",
            "status": 410,
            "code": "proposal_expired",
            "detail": "O prazo da proposta venceu.",
            "requestId": "req_1",
        },
    )
    with pytest.raises(AccountOpeningError) as raised:
        client_of(fake_api).proposals.issue_link("prop_1")
    error = raised.value
    assert (error.kind, error.status, error.code, error.request_id) == ("api", 410, "proposal_expired", "req_1")
    assert str(error) == "O prazo da proposta venceu."
    assert error.problem is not None
    assert error.problem["code"] == "proposal_expired"


def test_api_fora_do_ar_e_erro_de_rede() -> None:
    client = AccountOpening(base_url="http://127.0.0.1:9", audience="tenant-a", auth=StaticToken("t"), timeout=2)
    with pytest.raises(AccountOpeningError) as raised:
        client.proposals.get(id="prop_1")
    assert raised.value.kind == "network"


def test_opcoes_obrigatorias() -> None:
    with pytest.raises(AccountOpeningError) as raised:
        AccountOpening(base_url=" ", audience="tenant-a", auth=StaticToken("t"))
    assert raised.value.kind == "invalid_request"


def test_host_trocado_depois_da_criacao_tambem_nao_leva_credencial_sem_tls(fake_api: FakeApi) -> None:
    client = client_of(fake_api)
    client.api.configuration.host = "http://api.exemplo.com.br"
    with pytest.raises(AccountOpeningError, match="https"):
        client.proposals.files("prop_1")
    assert fake_api.calls == []


def test_credencial_so_sai_por_https_fora_do_proprio_computador() -> None:
    for base_url in ["http://api.exemplo.com.br", "ftp://api", "api.exemplo.com.br", "http://[::1"]:
        with pytest.raises(AccountOpeningError, match="https"):
            AccountOpening(base_url=base_url, audience="tenant-a", auth=StaticToken("t"))
    for base_url in ["http://localhost:8090", "http://127.0.0.1:8090", "http://[::1]:8090"]:
        AccountOpening(base_url=base_url, audience="tenant-a", auth=StaticToken("t"))


def test_id_token_e_trocado_antes_da_primeira_chamada(fake_api: FakeApi) -> None:
    def respond(call: Call) -> tuple[int, object]:
        return (200, token_response()) if call.path == "/oauth/token" else (200, SUMMARY)

    fake_api.respond = respond
    client = AccountOpening(base_url=fake_api.url, audience="tenant-a", auth=IdToken("google-id-token"))
    client.proposals.cancel("prop_1", {"expectedVersion": 3})
    exchange, cancel = fake_api.calls
    assert exchange.body["subject_token"] == "google-id-token"
    assert exchange.body["audience"] == "tenant-a"
    assert cancel.path == "/v1/proposals/prop_1/actions/cancel"
    assert cancel.body == {"expectedVersion": 3}
    assert cancel.headers["authorization"] == "Bearer api-token"
