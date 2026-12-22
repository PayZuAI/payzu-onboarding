"""Os recursos da API, com os mesmos nomes do SDK Node em snake_case. Corpos aceitam o modelo gerado ou um `dict`."""

from __future__ import annotations

import json
import types
from collections.abc import Callable
from datetime import datetime
from typing import Annotated, Any, TypeVar, Union, get_args, get_origin

import urllib3
from pydantic import BaseModel, ValidationError

from .errors import AccountOpeningError
from .generated.api.face_authentications_api import FaceAuthenticationsApi
from .generated.api.proposals_api import ProposalsApi
from .generated.api.tenant_settings_api import TenantSettingsApi
from .generated.api_client import ApiClient
from .generated.exceptions import ApiException
from .generated.models.create_face_authentication_request import CreateFaceAuthenticationRequest
from .generated.models.create_proposal_request import CreateProposalRequest
from .generated.models.domain_settings import DomainSettings
from .generated.models.embed_settings import EmbedSettings
from .generated.models.face_authentication import FaceAuthentication
from .generated.models.face_authentication_created import FaceAuthenticationCreated
from .generated.models.face_authentication_page import FaceAuthenticationPage
from .generated.models.issue_link_request import IssueLinkRequest
from .generated.models.lookup_proposal_request import LookupProposalRequest
from .generated.models.proposal_action_request import ProposalActionRequest
from .generated.models.proposal_created import ProposalCreated
from .generated.models.proposal_detail import ProposalDetail
from .generated.models.proposal_files import ProposalFiles
from .generated.models.proposal_journey import ProposalJourney
from .generated.models.proposal_link_issued import ProposalLinkIssued
from .generated.models.proposal_page import ProposalPage
from .generated.models.proposal_summary import ProposalSummary
from .generated.models.update_embed_settings_request import UpdateEmbedSettingsRequest
from .generated.models.update_tenant_domain_request import UpdateTenantDomainRequest

Result = TypeVar("Result")
Model = TypeVar("Model")


def _nested(annotation: Any) -> tuple[type[BaseModel] | None, bool]:  # noqa: ANN401
    """O modelo dentro da anotação de um campo, e se o campo é uma lista dele."""
    origin = get_origin(annotation)
    if origin is Annotated:
        return _nested(get_args(annotation)[0])
    if origin in (Union, types.UnionType):
        inner = [argument for argument in get_args(annotation) if argument is not type(None)]
        return _nested(inner[0]) if inner else (None, False)
    if origin is list:
        model, _ = _nested(get_args(annotation)[0])
        return model, True
    if isinstance(annotation, type) and issubclass(annotation, BaseModel):
        return annotation, False
    return None, False


def _unknown_keys(kind: type[BaseModel], value: dict[str, Any], path: str = "") -> list[str]:
    """As chaves que o modelo não conhece, com o caminho, descendo nos modelos aninhados: o `from_dict` gerado as
    descartaria em silêncio, e um campo com nome errado sumiria do pedido. Uma união não é varrida."""
    if "actual_instance" in kind.model_fields:
        return []
    fields = {(field.alias or name): field for name, field in kind.model_fields.items()}
    unknown: list[str] = []
    for key, item in value.items():
        field = fields.get(key)
        if field is None:
            unknown.append(f"{path}{key}")
            continue
        model, is_list = _nested(field.annotation)
        if model is None:
            continue
        children = list(enumerate(item)) if is_list and isinstance(item, list) else [(None, item)]
        for index, child in children:
            if isinstance(child, dict):
                prefix = f"{path}{key}[{index}]." if index is not None else f"{path}{key}."
                unknown += _unknown_keys(model, child, prefix)
    return unknown


def _model(kind: Any, value: Any) -> Any:  # noqa: ANN401
    """O corpo como modelo gerado: um `dict` é validado pelo modelo antes de sair, sem ida à API."""
    if not isinstance(value, dict):
        return value
    unknown = _unknown_keys(kind, value)
    if unknown:
        raise AccountOpeningError(f"Corpo fora do contrato: campo desconhecido '{unknown[0]}'.", kind="invalid_request")
    try:
        return kind.from_dict(value)
    except ValidationError as error:
        raise AccountOpeningError(
            f"Corpo fora do contrato: {error.errors()[0]['msg']}.", kind="invalid_request"
        ) from None  # A exceção original inclui os dados enviados, como CPF e CNPJ.


class _Resource:
    def __init__(self, api: ApiClient, timeout: float) -> None:
        self._api = api
        self._timeout = timeout

    def _call(self, operation: Callable[..., Result], **arguments: Any) -> Result:  # noqa: ANN401
        """Toda recusa vira `AccountOpeningError`: da API (Problem Details), da rede, da troca de token, de um argumento
        fora do contrato (antes da chamada) ou de uma resposta de sucesso fora dele."""
        try:
            return operation(**arguments, _request_timeout=self._timeout)
        except ValidationError as error:
            # A validação dos argumentos leva o nome da operação; a da resposta, o do modelo.
            if error.title == getattr(operation, "__qualname__", None):
                raise AccountOpeningError(
                    f"Argumento fora do contrato: {error.errors()[0]['msg']}.", kind="invalid_request"
                ) from error
            raise AccountOpeningError("A resposta da API está fora do contrato.", kind="api") from error
        except ApiException as error:
            body = (
                error.body if isinstance(error.body, (str, bytes)) else json.dumps(error.data) if error.data else None
            )
            raise AccountOpeningError.from_problem(int(error.status or 0), body) from error
        except urllib3.exceptions.HTTPError as error:
            raise AccountOpeningError("A chamada não chegou à API.", kind="network") from error


class ProposalsResource(_Resource):
    """Propostas: criar, acompanhar, emitir links e cancelar."""

    def __init__(self, api: ApiClient, timeout: float) -> None:
        super().__init__(api, timeout)
        self._proposals = ProposalsApi(api)

    def create(self, request: CreateProposalRequest | dict[str, Any]) -> ProposalCreated:
        """Idempotente por `clientCode`: o mesmo corpo devolve a existente (sem link); outro corpo é recusado. Com
        `embed`, a jornada é embutida e o link vem em `embedUrl`; sem ele, em `journeyUrl`."""
        return self._call(
            self._proposals.create_proposal, create_proposal_request=_model(CreateProposalRequest, request)
        )

    def list(
        self, *, status: list[str] | None = None, limit: int | None = None, cursor: str | None = None
    ) -> ProposalPage:
        """Todas as propostas, mais novas primeiro; `status` filtra por um ou vários."""
        return self._call(self._proposals.list_proposals, status=status, limit=limit, cursor=cursor)

    def get(
        self, *, id: str | None = None, client_code: str | None = None, tax_id: str | None = None
    ) -> ProposalDetail:
        """Consulte por id ou client_code. Para a proposta mais recente de um CPF ou CNPJ,
        use tax_id. O documento segue apenas no corpo do POST.
        """
        given = [value for value in (id, client_code, tax_id) if value is not None]
        if len(given) != 1 or not isinstance(given[0], str) or not given[0].strip():
            raise AccountOpeningError("Informe só um entre id, clientCode e taxId.", kind="invalid_request")
        if tax_id is not None:
            body = _model(LookupProposalRequest, {"taxId": tax_id})
            return self._call(self._proposals.lookup_proposal, lookup_proposal_request=body)
        return self._call(self._proposals.get_proposal, id=id, client_code=client_code)

    def journey(self, proposal_id: str) -> ProposalJourney:
        return self._call(self._proposals.get_proposal_journey, id=proposal_id)

    def files(self, proposal_id: str) -> ProposalFiles:
        return self._call(self._proposals.list_proposal_files, id=proposal_id)

    def issue_link(
        self, proposal_id: str, request: IssueLinkRequest | dict[str, Any] | None = None
    ) -> ProposalLinkIssued:
        """Um link novo, sem mensagem: o anterior deixa de abrir. Na jornada embutida, `embed` muda o destino para
        outra página ou app cadastrado. Guarde a URL; nenhuma leitura a devolve."""
        return self._call(
            self._proposals.issue_proposal_link,
            id=proposal_id,
            issue_link_request=_model(IssueLinkRequest, request or {}),
        )

    def cancel(self, proposal_id: str, request: ProposalActionRequest | dict[str, Any]) -> ProposalSummary:
        return self._call(
            self._proposals.cancel_proposal,
            id=proposal_id,
            proposal_action_request=_model(ProposalActionRequest, request),
        )


class FaceAuthenticationsResource(_Resource):
    """Autenticação facial avulsa: um CPF conferido pela face, sem proposta. Os nomes seguem o snake_case das rotas."""

    def __init__(self, api: ApiClient, timeout: float) -> None:
        super().__init__(api, timeout)
        self._faces = FaceAuthenticationsApi(api)

    def create(self, request: CreateFaceAuthenticationRequest | dict[str, Any]) -> FaceAuthenticationCreated:
        """Idempotente por `external_id`: com a tentativa aberta, o mesmo corpo a devolve com `capture_url` nova (a
        anterior deixa de abrir); outro corpo, ou tentativa encerrada, é recusado. Abra a `capture_url` na sua página
        ou no seu app."""
        return self._call(
            self._faces.create_face_authentication,
            create_face_authentication_request=_model(CreateFaceAuthenticationRequest, request),
        )

    def list(
        self,
        *,
        status: str | None = None,
        tax_id: str | None = None,
        company_tax_id: str | None = None,
        created_from: datetime | None = None,
        created_to: datetime | None = None,
        limit: int | None = None,
        cursor: str | None = None,
    ) -> FaceAuthenticationPage:
        """Todas as tentativas, mais novas primeiro. `created_from` e `created_to` precisam de fuso."""
        return self._call(
            self._faces.list_face_authentications,
            status=status,
            tax_id=tax_id,
            company_tax_id=company_tax_id,
            created_from=created_from,
            created_to=created_to,
            limit=limit,
            cursor=cursor,
        )

    def get(self, authentication_id: str) -> FaceAuthentication:
        return self._call(self._faces.get_face_authentication, authentication_id=authentication_id)


class SettingsResource(_Resource):
    """A configuração do tenant: as páginas e os apps em que a jornada pode ser embutida (gravar troca a seção
    inteira) e o domínio próprio em que os links abrem."""

    def __init__(self, api: ApiClient, timeout: float) -> None:
        super().__init__(api, timeout)
        self._settings = TenantSettingsApi(api)

    def embed(self) -> EmbedSettings:
        return self._call(self._settings.get_embed_settings)

    def update_embed(self, request: UpdateEmbedSettingsRequest | dict[str, Any]) -> EmbedSettings:
        return self._call(
            self._settings.update_embed_settings,
            update_embed_settings_request=_model(UpdateEmbedSettingsRequest, request),
        )

    def domain(self) -> DomainSettings:
        """O domínio em uso (`active`) e o que está em ativação (`pending`), com o registro de DNS a criar."""
        return self._call(self._settings.get_domain_settings)

    def update_domain(self, request: UpdateTenantDomainRequest | dict[str, Any]) -> DomainSettings:
        """Pede um domínio. Com o CNAME criado, os links passam a sair nele sozinhos; repetir o pedido confere o
        registro na hora."""
        return self._call(
            self._settings.update_domain_settings,
            update_tenant_domain_request=_model(UpdateTenantDomainRequest, request),
        )

    def delete_domain(self) -> None:
        """Os próximos links voltam ao endereço padrão. Mantenha o CNAME enquanto houver link enviado no domínio."""
        self._call(self._settings.delete_domain_settings)
