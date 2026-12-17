# payzu-onboarding (Python)

Use o SDK no servidor para criar propostas, acompanhar a análise e verificar callbacks. Guarde as credenciais no servidor. Entregue o link da jornada apenas ao cliente autenticado.

## Instalação

Use Python 3.10 ou superior e Git. Instale a partir da tag do repositório público.

```sh
python -m pip install "payzu-onboarding @ git+https://github.com/PayZuAI/payzu-onboarding.git@0.2.0#subdirectory=packages/python"
```

Para usar `GoogleAuth()`, substitua `payzu-onboarding` antes de `@` por `payzu-onboarding[google]`. O extra instala a biblioteca `google-auth`.

## Consultar uma proposta

No [sandbox](https://docs.payzu.com.br/docs/onboarding/primeiros-passos), defina `PAYZU_ONBOARDING_AUDIENCE` com o identificador da organização, `PAYZU_ONBOARDING_TOKEN` com o `access_token` da API e `PAYZU_PROPOSAL_ID` com o ID que você guardou na criação.

```python
from os import environ

from payzu_onboarding import AccountOpening, StaticToken

api = AccountOpening(
    base_url="https://api.sandbox.abrirconta.payzu.com.br",
    audience=environ["PAYZU_ONBOARDING_AUDIENCE"],
    auth=StaticToken(environ["PAYZU_ONBOARDING_TOKEN"]),
)
proposta = api.proposals.get(id=environ["PAYZU_PROPOSAL_ID"])
status = proposta.status
```

Use o status da proposta para atualizar seu sistema. O retorno do site ou app, por si só, não confirma a aprovação.

| Chamada                                      | Resultado                                                   |
| -------------------------------------------- | ----------------------------------------------------------- |
| `api.proposals.get(id=proposta.id)`          | Proposta com o ID que a PayZu devolveu na criação.          |
| `api.proposals.get(client_code="erp:4471")`  | Proposta com o código que você enviou na criação.           |
| `api.proposals.get(tax_id="11222333000181")` | Proposta mais recente do CPF ou CNPJ, com ou sem pontuação. |

Informe exatamente um identificador por consulta. Se omitir o identificador ou combinar campos, o SDK retorna `invalid_request` antes de chamar a API. Se a proposta não existir, a API responde `404` com `proposal_not_found`.

Com `id` ou `clientCode`, o SDK usa `GET /v1/proposals/lookup`. Escolha um código sem dados pessoais, pois ele aparece na URL. Para consultar por documento, o SDK envia `taxId` apenas no corpo de `POST /v1/proposals/lookup`. Evite registrar corpos de requisição e resposta.

## Criar e acompanhar

Escolha um `clientCode` único por proposta. Se uma tentativa falhar sem resposta, repita o mesmo corpo com o mesmo código. Se a proposta já existir, a API a devolve sem gerar outro link. A API recusa o mesmo código com dados diferentes.

```python
criada = api.proposals.create(
    {
        "clientCode": "erp:4471",
        "type": "COMPANY",
        "taxId": "11222333000181",
        "contact": "5511999990000",
    }
)
link = criada.journey_url
```

Envie um `dict` com os nomes da API em `camelCase` ou um modelo de `payzu_onboarding.generated.models`. O SDK indica o caminho de campos desconhecidos antes de enviar o pedido. As respostas são modelos Pydantic com atributos em `snake_case` e método `to_dict()`.

Guarde o ID e proteja o link. A consulta não devolve a URL. Se perder o link, use `api.proposals.issue_link(criada.id)`. O anterior deixa de funcionar.

Para listar propostas em análise ou com pendências, use `api.proposals.list(status=["IN_ANALYSIS", "WAITING_DATA"], limit=20)`. A API ordena da mais recente para a mais antiga. Se houver outra página, use `next_cursor` como cursor da próxima consulta.

| Recurso     | Métodos                                                             |
| ----------- | ------------------------------------------------------------------- |
| `proposals` | `create`, `list`, `get`, `journey`, `files`, `issue_link`, `cancel` |
| `settings`  | `embed`, `update_embed`                                             |

## Jornada embutida

Cadastre as origens do site e os endereços de retorno do app com uma conta autorizada para `settings:read` e `settings:write`. A atualização substitui as duas listas. Leia os destinos atuais e acrescente os novos sem duplicar entradas.

```python
atual = api.settings.embed()
origens = [*atual.allowed_origins, "https://app.suaempresa.com.br"]
retornos = [*atual.return_urls, "suaempresa://abertura"]
api.settings.update_embed(
    {
        "allowedOrigins": list(dict.fromkeys(origens)),
        "returnUrls": list(dict.fromkeys(retornos)),
    }
)

embutida = api.proposals.create(
    {
        "clientCode": "erp:4472",
        "type": "PERSON",
        "taxId": "52998224725",
        "contact": "5511999990000",
        "embed": {"origin": "https://app.suaempresa.com.br"},
    }
)
link = embutida.embed_url
```

- No site, use uma origem cadastrada em `embed.origin` e abra a `embedUrl` com `@payzu/onboarding-web`.
- No app, substitua a origem por `"host": "app"` dentro de `embed` e use `@payzu/onboarding-react-native`. Na WebView, `returnUrl` é opcional. No navegador externo, use uma URL HTTPS cadastrada como Universal Link ou App Link.

Com `embed`, a resposta traz `delivery = EMBEDDED` e `embedUrl`. A PayZu não envia o link ao titular. Sem `embed`, a resposta traz `delivery = LINK` e `journeyUrl`. A modalidade fica fixa na criação. Ao emitir outro link embutido, você pode indicar outro destino autorizado.

## Autenticação

| Opção                      | Quando usar                                                                  |
| -------------------------- | ---------------------------------------------------------------------------- |
| `StaticToken(token)`       | Você já tem um token da API ou uma função que o obtém.                       |
| `IdToken(token)`           | Você tem um ID token do Google ou uma função que o obtém.                    |
| `GoogleAuth(audience=...)` | A biblioteca `google-auth` obtém o ID token da conta de serviço do processo. |

O SDK troca o ID token do Google por um token da API e o renova antes do vencimento. Reutilize o cliente para compartilhar essa troca entre chamadas simultâneas. Se fornecer um token da API diretamente, cuide da renovação.

A audiência do ID token do Google é a que a PayZu informou para o ambiente. Já a audiência do cliente identifica a organização. Em produção, use `https://api.abrirconta.payzu.com.br` com credenciais e callbacks de produção.

## Erros

Trate `AccountOpeningError` pelo campo `code`. Para investigar uma falha, use `kind` (`api`, `auth`, `network` ou `invalid_request`), `status` e `request_id`. Evite registrar `problem`, que contém o corpo da resposta.

Se receber `proposal_expired`, crie outra proposta. Para `503 compliance_unavailable` na criação, tente novamente mais tarde com o mesmo corpo e `clientCode`.

## Callbacks

Confira a assinatura sobre os bytes recebidos antes de interpretar o JSON. O SDK recusa assinaturas inválidas, timestamps fora da janela de cinco minutos e eventos conhecidos com corpo inválido.

No Flask, use `request.get_data()` para obter os bytes.

```python
from os import environ

from payzu_onboarding import verify_callback

evento = verify_callback(
    headers=request.headers,
    body=request.get_data(),
    secret=environ["PAYZU_CALLBACK_SECRET"],
)
```

A função devolve o modelo do evento, como `CallbackProposalDecided`, ou `UnknownCallback` para eventos novos. Ajuste a janela de tempo com `tolerance_seconds`.

Ignore eventos desconhecidos com assinatura válida e responda com HTTP 2xx. Descarte repetições pelo `id` do evento. Em `account_opening.delivered`, guarde os dados da conta na primeira entrega e confira também `data.account.providerAccountId`. Uma segunda via tem outro `id` e os mesmos dados. Consulte os [eventos e seus campos](https://docs.payzu.com.br/docs/onboarding/callbacks-eventos).

## Desenvolvimento

```sh
uv venv && uv pip install -e ".[google]" pytest ruff mypy types-python-dateutil
ruff check . && ruff format --check . && mypy && pytest
```

`payzu_onboarding/generated` sai do contrato (`node scripts/generate-clients.mjs` na raiz do workspace) e nunca é editado à mão.
