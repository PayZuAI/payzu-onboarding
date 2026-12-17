# @payzu/onboarding

SDK Node.js da API de abertura de conta PayZu. Cria e acompanha propostas, entrega a jornada por link ou embutida no seu site ou app, cadastra onde ela pode aparecer e verifica os callbacks.

## Requisitos

- Node.js 20 ou mais recente (`fetch` nativo); ESM e CommonJS.
- Uma conta de serviço do Google autorizada pela PayZu para o seu tenant (ou um token da API obtido por fora).
- TypeScript opcional: os tipos vêm no pacote, gerados do contrato OpenAPI.

```sh
npm install @payzu/onboarding
# para autenticar com a conta de serviço do Google (Cloud Run, GCE, credenciais locais):
npm install google-auth-library
```

## Autenticação

A API aceita a conta de serviço do Google que a PayZu autorizou para o seu tenant: o SDK troca o ID token dela pelo token da API e renova sozinho antes de vencer.

```ts
import { AccountOpening } from '@payzu/onboarding';

const api = new AccountOpening({
  baseUrl: 'https://api.abrirconta.payzu.com.br',
  audience: 'seu-tenant',
  auth: { google: true },
});
```

Outras formas: `auth: { idToken }` com um ID token (ou uma função que o obtém) emitido para `baseUrl`, e `auth: { token }` com um token da API obtido por fora. `scopes` restringe os escopos do grant.

## Criar uma proposta

```ts
const created = await api.proposals.create({
  clientCode: `conta:${accountId}:1`,
  type: 'COMPANY',
  taxId: '12345678000195',
  contact: '5511999999999', // celular (ou e-mail) que recebe o código de confirmação
});

created.delivery; // 'LINK'
created.journeyUrl; // a página da jornada, para o titular; nunca em log
```

- `clientCode` é a chave de idempotência por tenant: o mesmo corpo devolve a mesma proposta (sem link); corpo diferente é `409 client_code_conflict`. Nova tentativa de abertura = `clientCode` novo.
- **Nenhuma leitura devolve o link.** Guarde o `journeyUrl`. Para um link novo, `proposals.issueLink(id)`: o anterior deixa de abrir.

## Jornada embutida

Com `embed`, a jornada aparece dentro da sua página (iframe) ou do seu app (WebView), e o serviço nunca manda link ao titular.

Cadastre as origens do site e os endereços de retorno do app com uma conta autorizada para `settings:read` e `settings:write`. A atualização substitui as duas listas. Leia os destinos atuais e acrescente os novos sem duplicar entradas.

```ts
const atual = await api.settings.embed();
await api.settings.updateEmbed({
  allowedOrigins: [...new Set([...atual.allowedOrigins, 'https://app.suaempresa.com.br'])],
  returnUrls: [...new Set([...atual.returnUrls, 'suaempresa://abertura'])],
});

const created = await api.proposals.create({
  clientCode: `conta:${accountId}:1`,
  type: 'COMPANY',
  taxId: '12345678000195',
  contact: '5511999999999',
  embed: { origin: 'https://app.suaempresa.com.br' }, // ou { host: 'app', returnUrl: 'suaempresa://abertura' }
});

created.delivery; // 'EMBEDDED'
created.embedUrl; // entregue à página (@payzu/onboarding-web) ou ao app (@payzu/onboarding-react-native); nunca em log nem em URL de página
```

- A origem exata do site (`embed.origin`, com esquema, host e porta) precisa estar em `allowedOrigins`. Se informar `embed.returnUrl`, cadastre o endereço em `returnUrls`. Com `{ host: 'app' }` sem `returnUrl`, o app dispensa esse cadastro.
- O modo (`delivery`) fica fixado na criação. Para um link novo (a aba foi fechada, o app foi reinstalado), `proposals.issueLink(id, { embed })`: o anterior deixa de abrir, o titular confirma o código de novo e `embed` pode trocar o destino (do site para o app, por exemplo).

## Consultar uma proposta

No servidor, configure `PAYZU_ONBOARDING_TOKEN` com o token de acesso do sandbox, `PAYZU_ONBOARDING_AUDIENCE` com o identificador da sua organização e `PAYZU_PROPOSAL_ID` com o ID devolvido na criação. Salve o exemplo em `consulta.mjs` e execute `node consulta.mjs`.

```js
import { AccountOpening } from '@payzu/onboarding';

const api = new AccountOpening({
  baseUrl: 'https://api.sandbox.abrirconta.payzu.com.br',
  audience: process.env.PAYZU_ONBOARDING_AUDIENCE,
  auth: { token: process.env.PAYZU_ONBOARDING_TOKEN },
});

const proposal = await api.proposals.get({ id: process.env.PAYZU_PROPOSAL_ID });
console.log(proposal.status);
```

Use um identificador por consulta.

| Chamada                                                | Resultado                                                                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `api.proposals.get(id)` ou `api.proposals.get({ id })` | Consulta o ID em `GET /v1/proposals/lookup?id=...`.                                                                                        |
| `api.proposals.get({ clientCode })`                    | Consulta o código enviado na criação em `GET /v1/proposals/lookup?clientCode=...`.                                                         |
| `api.proposals.get({ taxId })`                         | Obtém a proposta mais recente do titular. Envia o CPF ou CNPJ no corpo de `POST /v1/proposals/lookup` para manter o documento fora da URL. |

Se não encontrar a proposta, o SDK lança `AccountOpeningError` com `status` 404 e `code` igual a `proposal_not_found`.

### Atualizar da versão 0.1.0

Se você já usa `proposals.get(id)`, atualize o pacote e mantenha a chamada. Para buscar por documento, troque `proposals.search({ taxId })` por `proposals.get({ taxId })`. A resposta agora é uma única proposta. Leia `proposal.status` diretamente.

Na criação embutida, envie `embed` e remova `journey` e `variables`. Confira [os campos e filtros que mudaram](https://docs.payzu.com.br/docs/onboarding/autenticacao#migrar-sdk) e [como consultar a proposta](https://docs.payzu.com.br/docs/onboarding/consultar-proposta).

## Erros

Toda recusa vira `AccountOpeningError` com `kind`, `status`, `code` (estável; decida por ele, nunca pela mensagem), `requestId` e `problem` (o corpo inteiro, como a API mandou).

| `kind`            | Quando                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `api`             | A API respondeu 4xx/5xx com Problem Details; `code` e `status` preenchidos.                                               |
| `auth`            | A troca de token falhou (`code` = `invalid_grant`, `invalid_target`, `invalid_scope`…) ou o ID token não pôde ser obtido. |
| `network`         | A chamada não chegou à API (`cause` traz o erro do `fetch`).                                                              |
| `invalid_request` | Opção obrigatória ausente ao criar o cliente, consulta sem exatamente um identificador ou callback sem assinatura válida. |

Códigos que todo integrador trata:

| Código                         | HTTP | Mensagem                                                                         |
| ------------------------------ | ---- | -------------------------------------------------------------------------------- |
| `client_code_conflict`         | 409  | O clientCode já foi usado com outro conteúdo.                                    |
| `embed_origin_not_allowed`     | 400  | A origem não está entre as páginas autorizadas a embutir a jornada deste tenant. |
| `embed_return_url_not_allowed` | 400  | A URL de retorno não está entre as cadastradas para o app deste tenant.          |
| `proposal_expired`             | 410  | O prazo da proposta venceu.                                                      |
| `proposal_not_open`            | 409  | A proposta já foi decidida, expirou ou foi cancelada.                            |

```ts
import { AccountOpeningError } from '@payzu/onboarding';

try {
  await api.proposals.issueLink(id);
} catch (error) {
  if (error instanceof AccountOpeningError && error.code === 'proposal_expired') return createNewProposal();
  throw error;
}
```

## Callbacks

A URL e o segredo do tenant ficam no cadastro feito pela PayZu; `callbackUrl` na criação troca a URL para aquela proposta. Cada entrega chega com `X-Callback-Signature` (`sha256=` HMAC-SHA256 de `<timestamp>.<corpo>`) e `X-Callback-Timestamp`. Verifique sobre o corpo cru, antes de qualquer parse:

```ts
import express from 'express';
import { isKnownCallback, verifyCallback } from '@payzu/onboarding';

app.post('/callbacks/payzu', express.raw({ type: '*/*' }), (req, res) => {
  const envelope = verifyCallback({ headers: req.headers, body: req.body, secret: process.env.PAYZU_CALLBACK_SECRET });
  if (!isKnownCallback(envelope)) return res.sendStatus(204); // evento novo: ignore e responda 2xx
  switch (envelope.event) {
    case 'proposal.decided':
      return decide(envelope.proposal.id, envelope.data.status).then(() => res.sendStatus(204)); // APPROVED | REPROVED
    default:
      return res.sendStatus(204);
  }
});
```

`CallbackEnvelope` vem do contrato e é uma união por `event`: o `switch` estreita `data`. Eventos novos podem chegar a qualquer momento: o que esta versão não conhece volta como `UnknownCallbackEnvelope` (assinatura e envelope conferidos, `event` como chegou e `data` sem tipo), e `isKnownCallback` o separa; ignore os que não conhece e responda 2xx, senão a entrega volta nas novas tentativas.

| `event`                     | `data`                                                                       |
| --------------------------- | ---------------------------------------------------------------------------- |
| `proposal.submitted`        | `{ status: 'IN_ANALYSIS', resubmitted? }`                                    |
| `proposal.waiting_data`     | `{ status: 'WAITING_DATA', reasons: [{ code, description }], steps: [...] }` |
| `proposal.decided`          | `{ status: 'APPROVED' \| 'REPROVED' }`                                       |
| `proposal.kyc_revoked`      | `{ reasons: [{ code, description }] }`                                       |
| `proposal.closed`           | `{ status: 'CANCELED' \| 'EXPIRED' }`                                        |
| `account_opening.delivered` | `{ status: 'DELIVERED', bankReference, account, holder }`                    |

Você recebe `account_opening.delivered` se a sua organização provisiona a própria credencial e a conta foi aberta em um banco parceiro. Guarde os dados na primeira entrega. Eles ficam disponíveis apenas no callback.

- `data.account` traz `providerAccountId`, `branch` e `accountNumber`. Se o banco omitir a agência ou o número, o campo correspondente vem como texto vazio.
- `data.holder` é obrigatório. Cada um dos campos `name`, `email` e `emailVerifiedAt` pode vir como `null`.

Descarte repetições pelo `id` do evento. Para `account_opening.delivered`, confira também `data.account.providerAccountId`. Uma segunda via enviada pela PayZu traz um novo `id` com os mesmos dados da conta.

O SDK recusa eventos conhecidos com corpo inválido e assinaturas com mais de cinco minutos. Ajuste essa janela com `toleranceSeconds`.

## Sandbox

Use `baseUrl` do ambiente de sandbox fornecido pela PayZu. O desfecho é decidido pelo documento informado:

| Documento                                                                              | Resultado                                                                                |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `000.000.001-91` / `00.000.000/0001-91`                                                | reprovado                                                                                |
| `390.533.447-05` (pessoa) ou `11.222.333/0001-81` (empresa cujo quadro tem essa sócia) | fila do analista                                                                         |
| qualquer outro válido                                                                  | aprovado; empresa com quadro `529.982.247-25` (administrador) e `987.654.321-00` (sócio) |

Os sócios de uma empresa têm jornada própria, e a empresa só é decidida depois que cada sócio exigido conclui a dele.

O código de confirmação do contato é fixo no sandbox e nenhuma mensagem é enviada.

## Tipos

Todos os corpos e respostas são tipados a partir do contrato (`openapi.yaml`, também em `openapi.json`), o mesmo de que saem os SDKs das outras linguagens. `api.api` expõe o cliente HTTP tipado por rota para o que os recursos não embrulham. A lista traz todas as propostas, mais novas primeiro, e filtra só por status, em array: `proposals.list({ status: ['IN_ANALYSIS', 'WAITING_DATA'] })`. A consulta recebe um só identificador (`id`, `clientCode` ou `taxId`); nenhum ou mais de um é `invalid_request` antes de chamar a API.

## Versões suportadas

O SDK Node.js pode receber atualizações independentemente dos pacotes Web e React Native. Consulte a [instalação e os exemplos de cada pacote](https://docs.payzu.com.br/sdks/onboarding). Correções entram na versão mais recente.
