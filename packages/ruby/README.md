# payzu-onboarding (Ruby)

Use o SDK no servidor para criar propostas, acompanhar a análise e verificar callbacks. Guarde as credenciais no servidor. Entregue o link da jornada apenas ao cliente autenticado.

## Instalação

Use Ruby 3.1 ou superior e Git. Adicione a gem ao `Gemfile` e execute `bundle install`.

```ruby
gem 'payzu-onboarding', git: 'https://github.com/PayZuAI/payzu-onboarding.git', tag: '0.2.0', glob: 'packages/ruby/*.gemspec'
```

Se usar `PayZu::Onboarding::Auth.google`, adicione também `gem 'googleauth'` ao `Gemfile`.

## Consultar uma proposta

No [sandbox](https://docs.payzu.com.br/docs/onboarding/primeiros-passos), defina `PAYZU_ONBOARDING_AUDIENCE` com o identificador da organização, `PAYZU_ONBOARDING_TOKEN` com o `access_token` da API e `PAYZU_PROPOSAL_ID` com o ID que você guardou na criação.

```ruby
require 'payzu/onboarding'

api = PayZu::Onboarding::AccountOpening.new(
  base_url: 'https://api.sandbox.abrirconta.payzu.com.br',
  audience: ENV.fetch('PAYZU_ONBOARDING_AUDIENCE'),
  auth: PayZu::Onboarding::Auth.static_token(ENV.fetch('PAYZU_ONBOARDING_TOKEN'))
)
proposta = api.proposals.get(id: ENV.fetch('PAYZU_PROPOSAL_ID'))
status = proposta.status
```

Use o status da proposta para atualizar seu sistema. O retorno do site ou app, por si só, não confirma a aprovação.

| Chamada                                       | Resultado                                                   |
| --------------------------------------------- | ----------------------------------------------------------- |
| `api.proposals.get(id: proposta.id)`          | Proposta com o ID que a PayZu devolveu na criação.          |
| `api.proposals.get(client_code: 'erp:4471')`  | Proposta com o código que você enviou na criação.           |
| `api.proposals.get(tax_id: '11222333000181')` | Proposta mais recente do CPF ou CNPJ, com ou sem pontuação. |

Informe exatamente um identificador por consulta. Se omitir o identificador ou combinar campos, o SDK retorna `:invalid_request` antes de chamar a API. Se a proposta não existir, a API responde `404` com `proposal_not_found`.

Com `id` ou `clientCode`, o SDK usa `GET /v1/proposals/lookup`. Escolha um código sem dados pessoais, pois ele aparece na URL. Para consultar por documento, o SDK envia `taxId` apenas no corpo de `POST /v1/proposals/lookup`. Evite registrar corpos de requisição e resposta.

## Criar e acompanhar

Escolha um `clientCode` único por proposta. Se uma tentativa falhar sem resposta, repita o mesmo corpo com o mesmo código. Se a proposta já existir, a API a devolve sem gerar outro link. A API recusa o mesmo código com dados diferentes.

```ruby
criada = api.proposals.create(
  clientCode: 'erp:4471',
  type: 'COMPANY',
  taxId: '11222333000181',
  contact: '5511999990000'
)
link = criada.journey_url
```

Envie um Hash com os nomes da API em `camelCase` ou um modelo de `PayZuOnboardingGenerated`. O SDK indica o caminho de campos desconhecidos antes de enviar o pedido. As respostas têm atributos em `snake_case` e método `to_hash`. Valores novos de enum chegam como texto.

Guarde o ID e proteja o link. A consulta não devolve a URL. Se perder o link, use `api.proposals.issue_link(criada.id)`. O anterior deixa de funcionar.

Para listar propostas em análise ou com pendências, use `api.proposals.list(status: %w[IN_ANALYSIS WAITING_DATA], limit: 20)`. A API ordena da mais recente para a mais antiga. Se houver outra página, use `next_cursor` como cursor da próxima consulta.

| Recurso     | Métodos                                                             |
| ----------- | ------------------------------------------------------------------- |
| `proposals` | `create`, `list`, `get`, `journey`, `files`, `issue_link`, `cancel` |
| `settings`  | `embed`, `update_embed`                                             |

## Jornada embutida

Cadastre as origens do site e os endereços de retorno do app com uma conta autorizada para `settings:read` e `settings:write`. A atualização substitui toda a configuração. Leia `api.settings.embed` antes de alterar os destinos e mantenha os que ainda estão em uso.

```ruby
atual = api.settings.embed
api.settings.update_embed(
  allowedOrigins: atual.allowed_origins | ['https://app.suaempresa.com.br'],
  returnUrls: atual.return_urls | ['suaempresa://abertura']
)
embutida = api.proposals.create(
  clientCode: 'erp:4472',
  type: 'PERSON',
  taxId: '52998224725',
  contact: '5511999990000',
  embed: { origin: 'https://app.suaempresa.com.br' }
)
link = embutida.embed_url
```

- No site, use uma origem cadastrada em `embed.origin` e abra a `embedUrl` com `@payzu/onboarding-web`.
- No app, substitua a origem por `"host": "app"` dentro de `embed` e use `@payzu/onboarding-react-native`. Na WebView, `returnUrl` é opcional. No navegador externo, use uma URL HTTPS cadastrada como Universal Link ou App Link.

Com `embed`, a resposta traz `delivery = EMBEDDED` e `embedUrl`. A PayZu não envia o link ao titular. Sem `embed`, a resposta traz `delivery = LINK` e `journeyUrl`. A modalidade fica fixa na criação. Ao emitir outro link embutido, você pode indicar outro destino autorizado.

## Autenticação

| Opção                        | Quando usar                                                           |
| ---------------------------- | --------------------------------------------------------------------- |
| `Auth.static_token(token)`   | Você já tem um token da API. Também pode passar um bloco que o obtém. |
| `Auth.id_token(token)`       | Você tem um ID token do Google ou um bloco que o obtém.               |
| `Auth.google(audience: ...)` | A gem `googleauth` obtém o ID token da conta de serviço do processo.  |

Os métodos ficam em `PayZu::Onboarding::Auth`.

O SDK troca o ID token do Google por um token da API e o renova antes do vencimento. Reutilize o cliente para compartilhar essa troca entre chamadas simultâneas. Se fornecer um token da API diretamente, cuide da renovação.

A audiência do ID token do Google é a que a PayZu informou para o ambiente. Já a audiência do cliente identifica a organização. Em produção, use `https://api.abrirconta.payzu.com.br` com credenciais e callbacks de produção.

## Erros

Trate `PayZu::Onboarding::Error` pelo campo `code`. Para investigar uma falha, use `kind` (`:api`, `:auth`, `:network` ou `:invalid_request`), `status` e `request_id`. Evite registrar `problem`, que contém o corpo da resposta.

Se receber `proposal_expired`, crie outra proposta. Para `503 compliance_unavailable` na criação, tente novamente mais tarde com o mesmo corpo e `clientCode`.

## Callbacks

Confira a assinatura sobre os bytes recebidos antes de interpretar o JSON. O SDK recusa assinaturas inválidas, timestamps fora da janela de cinco minutos e eventos conhecidos com corpo inválido.

No Rails, use `request.raw_post`. O argumento `headers:` também aceita um Hash ou o ambiente do Rack.

```ruby
evento = PayZu::Onboarding::Callbacks.verify(
  headers: request.headers,
  body: request.raw_post,
  secret: ENV.fetch('PAYZU_CALLBACK_SECRET')
)
```

A função devolve o modelo do evento, como `PayZuOnboardingGenerated::CallbackProposalDecided`, ou `PayZu::Onboarding::Callbacks::UnknownCallback` para eventos novos. Ajuste a janela de tempo com `tolerance_seconds:`.

Ignore eventos desconhecidos com assinatura válida e responda com HTTP 2xx. Descarte repetições pelo `id` do evento. Em `account_opening.delivered`, guarde os dados da conta na primeira entrega e confira também `data.account.providerAccountId`. Uma segunda via tem outro `id` e os mesmos dados. Consulte os [eventos e seus campos](https://docs.payzu.com.br/docs/onboarding/callbacks-eventos).

## Desenvolvimento

```sh
bundle install
bundle exec rubocop && bundle exec rspec
```

`generated/` sai do contrato (`node scripts/generate-clients.mjs` na raiz do workspace) e nunca é editado à mão.
