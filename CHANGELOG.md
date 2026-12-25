# Changelog

Uma versão de desenvolvimento para todos os pacotes de abertura de conta (`@payzu/onboarding`, `@payzu/onboarding-web`, `@payzu/onboarding-react-native`). O número fica em `VERSION`; `node scripts/set-version.mjs X.Y.Z` o grava em todos os manifestos.

## 0.4.0

### Novo

- python: o SDK sai no PyPI. Troque a instalação pelo GitHub por `pip install payzu-onboarding`.
- ruby: o SDK sai no RubyGems. Troque a instalação pelo GitHub por `gem 'payzu-onboarding'`.
- php: o SDK sai no Packagist. Troque a instalação pelo GitHub por `composer require payzu/onboarding`.
- java: o SDK sai no Maven Central, como `br.com.payzu:payzu-onboarding`. Tire do projeto o repositório Maven do GitHub.
- node: `timeoutMs` limita cada chamada, inclusive a troca do token. O padrão é de 30 s. Antes, o SDK não tinha limite próprio.

### Mudanças incompatíveis

- react-native: `AccountOpeningView` e `FaceVerificationView` precisam de `crypto.getRandomValues`. Instale `react-native-get-random-values` e importe-o na entrada do app. Sem ele, a tela mostra o erro `unsupported` em vez de carregar.
- go: em `FaceAuthenticationPageItemsInner`, `CheckKind` passa de `string` para `NullableString`. `GetCheckKind()` continua devolvendo `string`, vazia quando a API manda nulo.

### Correções

- python e ruby: `check_kind` nulo não derruba mais a lista de autenticações faciais.
- node, php, java e go: `check_kind` da lista de autenticações faciais aceita nulo no tipo.
- node: a chamada não segue redirecionamento, para o token nunca ir a outro endereço. `verifyCallback` recusa segredo vazio e `timestamp` fora do formato.
- web e react-native: o evento que chega com formato inesperado é ignorado, e só links `https`, `http`, `mailto`, `tel` e `sms` são entregues ou abertos.
- react-native: sair da tela enquanto a sessão carrega não deixa mais a verificação facial aberta no servidor.

## 0.3.1

### Correções

- android, ios e react-native: depois de um `error` da página, sair da verificação facial não cancela mais a tentativa no servidor. A captura pode já ter sido enviada: consulte o resultado no seu servidor.
- go: um campo novo na resposta da API não derruba mais a chamada. Antes, o cliente recusava qualquer campo que a versão dele não conhecia.
- react-native: no Android, abrir a verificação facial a partir de um link ou de um aviso, com o app já aberto, não cancela mais a tentativa que acabou de começar.
- web: se a página do `iframe` não responde em 30 s, o SDK entrega `error` com `code: 'page_load_timeout'`. Antes, com o serviço fora do ar, a sua página não recebia aviso nenhum.
- O endereço de sandbox sai do contrato, dos exemplos e da coleção Postman, porque o ambiente foi desligado. No exemplo de backend, `criar` e `facial` passam a exigir o documento.
- android: girar a tela durante a verificação facial não encerra mais a tentativa. O SDK só avisa o cancelamento quando o app sai da tela de verdade.

## 0.3.0

### Novo

- Autenticação facial avulsa, sem proposta. Os SDKs de servidor ganham `faceAuthentications` (`create`, `list` e `get`; `face_authentications` em Python e Ruby, `FaceAuthentications` em Go, `faceAuthentications()` em Java), sobre `POST` e `GET /v1/face/authentications` e `GET /v1/face/authentications/{id}`, com os escopos `face:write` e `face:read`. A `capture_url` abre no navegador, na página (`embed.origin`) ou no app (`embed.host = 'app'`).
- Callback `face_authentication.updated` nos tipos e nos verificadores de todas as linguagens. Ele traz `face_authentication` no lugar de `proposal`. A versão 0.2.0 recusa esse evento: atualize o SDK do servidor antes de usar a autenticação facial.
- web: `mountFaceVerification` e o componente `FaceVerificationFrame` (`@payzu/onboarding-web/react`).
- react-native: `FaceVerificationView` e `useFaceVerification`. Sair da tela ou mandar o app para segundo plano encerra a tentativa, como no Android.
- Domínio próprio: `settings.domain`, `settings.updateDomain` e `settings.deleteDomain` (com o nome de cada linguagem) pedem, leem e removem o domínio em que os links saem. Os SDKs de página e de app abrem o link em qualquer domínio, sem opção nova.
- Coleção Postman com as rotas da autenticação facial e do domínio próprio.
- Exemplos: `facial`, `facial-status` e `dominio` no backend, e a verificação facial na página e no app Expo.

### Mudanças incompatíveis

- node: em `VerifiedCallback`, `proposal` só existe depois de conferir o `event`, porque `face_authentication.updated` não tem proposta. Quem lia `envelope.proposal` antes do `switch` precisa mover a leitura para dentro dele.
- `baseUrl` sai de `settings/embed` (leitura e gravação): o domínio dos links agora é pedido em `settings/domain`, que confere o DNS e emite o certificado. Mandar `baseUrl` responde `400`.
- web e react-native: as mensagens de link recusado falam em "link", e não mais em `embedUrl`, porque valem também para a `capture_url`.

### Correções

- Python e PHP: os filtros de data da lista saem em ISO 8601 na consulta.
- Go e Ruby: com a depuração ligada, o cliente registra só operação, status HTTP e duração. Antes, cabeçalhos e corpos saíam inteiros no log, com o token de acesso e os dados do titular.

## 0.2.0

### Consulta de propostas e integração nativa

- Python, Go, PHP, Ruby e Java usam `GET /v1/proposals/lookup` por ID ou código do cliente. Para CPF ou CNPJ, enviam `taxId` no corpo de `POST /v1/proposals/lookup`. O Postman abre a consulta por ID e reserva o documento para o POST.
- Os SDKs de iOS e Android conferem o destino do link de app antes de carregar a jornada. Os eventos de encerramento da verificação facial podem chegar sem ID de proposta.
- O Composer lê o pacote PHP na raiz. O Gradle e o Maven podem baixar os artefatos Java e Android sem credenciais. Veja os [guias de instalação](https://docs.payzu.com.br/sdks/onboarding).

### Novo

- Web e React Native validam o formato de `/embed/{token}` e o destino antes de abrir a jornada. O evento `closed` também aceita `completed` e `canceled` na verificação facial.
- O componente React mantém o título quando recebe outro link e restaura o título padrão quando a propriedade é removida.
- O app interpreta URLs de retorno no Android e no iOS mesmo quando o suporte nativo a `URL` é incompleto. O navegador do Expo exige o retorno informado na emissão do link. O hook descarta os eventos da sessão anterior ao abrir outra.
- Node.js aceita a chamada `proposals.get(id)` da versão 0.1.0 e envia o ID para `GET /v1/proposals/lookup?id=...` sem mudar o código de quem já usa esse formato.

- Jornada embutida escolhida pelo integrador: `embed` na criação (`{ origin }` da sua página ou `{ host: 'app' }`, com `returnUrl` opcional) devolve `embedUrl` e `delivery: 'EMBEDDED'`, sem `journey`; `settings.embed()` e `settings.updateEmbed()` (escopos `settings:read` e `settings:write`) leem e gravam as origens das páginas e as URLs de retorno dos apps; `issueLink(id, { embed })` emite um link novo e pode trocar o destino (do site para o app). `delivery` (`LINK` | `EMBEDDED`) sai em toda proposta: criação, link, consulta, lista e callback.
- Página da jornada: "Tirar foto" abre a câmera dentro da página, com a moldura do documento (cartão, passaporte ou folha), nitidez conferida antes do envio (foto desfocada pede outra) e foto recortada e reduzida a até 2048 px em JPEG; sem câmera ou sem permissão, cai para a câmera do aparelho. Enquanto a câmera está aberta, `step` é reemitido com `viewport: 'full'`.
- Contrato público pronto para geradores (`openapi.yaml` e `openapi.json`): servidores de produção e sandbox, um esquema de segurança, corpos de pedido nomeados, `CallbackEnvelope` e `callbacks` na criação da proposta (`callbackUrl`), e exemplo em toda resposta de sucesso.
- Android: artefatos `br.com.payzu:onboarding` (`AccountOpeningView`, para telas com views) e `br.com.payzu:onboarding-compose` (`AccountOpening`, `rememberAccountOpeningController`), API 24+: a jornada numa `WebView` protegida (ponte restrita à origem da jornada por `WebMessageListener`, nonce, sem arquivos nem conteúdo misto), câmera e seletor de arquivo ligados à Activity, telas de carregando e falha com "Tentar novamente", `AccountOpeningController`, `NavigationPolicy` e `BridgeMessageParser` com a mesma semântica do iOS e do React Native. Instalação pelo repositório Maven público da versão.
- Python: pacote `payzu-onboarding` (3.10+), instalado por git a partir do repositório de distribuição: `AccountOpening(base_url, audience, auth)` com `proposals` e `settings` tipados pelo contrato (Pydantic), autenticação `GoogleAuth` (extra `[google]`), `IdToken` e `StaticToken` com troca e renovação do token de acesso, `AccountOpeningError` com `kind`, `status`, `code`, `request_id` e `problem`, e `sign_callback`/`verify_callback` com a mesma régua do pacote Node.
- Go: módulo `github.com/PayZuAI/payzu-onboarding/packages/go` (1.23+, só biblioteca padrão), pelo repositório de distribuição com a tag `packages/go/vX.Y.Z`: `onboarding.New(Options{BaseURL, Audience, Auth})` com `Proposals` e `Settings` tipados pelo contrato, `GoogleAuth` (metadata server), `IDToken` e `StaticToken`, `*onboarding.Error` com `Kind`, `Status`, `Code`, `RequestID` e `Problem`, e `SignCallback`/`VerifyCallback`.
- Java: artefato `br.com.payzu:payzu-onboarding` (Java 11+, `java.net.http` e Jackson), no repositório Maven da versão: `AccountOpening.builder()` com `proposals()` e `settings()`, `Auth.google()` (com a `google-auth-library` opcional), `Auth.idToken` e `Auth.staticToken`, `AccountOpeningException` com `getKind()`, `getStatus()`, `getCode()`, `getRequestId()` e `getProblem()`, e `Callbacks.sign`/`Callbacks.verify`; enum desconhecido vira `UNKNOWN_DEFAULT_OPEN_API`.
- PHP: pacote `payzu/onboarding` (PHP 8.1+, Guzzle 7), instalado do repositório de distribuição: `new AccountOpening($baseUrl, $audience, $auth)` com `proposals` e `settings` tipados pelo contrato, corpo em array ou modelo conferido antes de sair e resposta conferida ao chegar, `Auth::google()` (com `google/auth`), `Auth::idToken` e `Auth::staticToken`, `AccountOpeningException` com `kind`, `status`, `errorCode`, `requestId` e `problem`, e `Callbacks::sign`/`Callbacks::verify` com o evento no modelo dele.
- Ruby: gem `payzu-onboarding` (Ruby 3.1+, Faraday 2), por git a partir do repositório de distribuição: `PayZu::Onboarding::AccountOpening.new(base_url:, audience:, auth:)` com `proposals` e `settings`, `Auth.google` (com `googleauth`), `Auth.id_token` e `Auth.static_token` com troca única sob concorrência, `PayZu::Onboarding::Error` com `kind`, `status`, `code`, `request_id` e `problem`, e `Callbacks.sign`/`Callbacks.verify` (cabeçalhos em Hash, Rack ou Rails).
- iOS: pacote SwiftPM `PayZuOnboarding` (iOS 15+): `AccountOpeningView` (SwiftUI) e `AccountOpeningViewController` (UIKit) com a jornada numa `WKWebView` protegida, telas de carregando e erro com "Tentar novamente", `AccountOpeningController` (`present`, `dismiss`, `handle`), `NavigationPolicy` e `BridgeMessageParser` com a mesma semântica do React Native.
- react-native: a `AccountOpeningView` mostra "Carregando…" enquanto a página carrega e, quando ela não carrega (sem rede, resposta HTTP de erro, processo da página morto, tempo esgotado), mostra o erro com "Tentar de novo"; `renderLoading`, `renderError`, `messages`, `loadTimeoutMs`, `onLoadError` e `reload()` pela ref.
- react-native: `useAccountOpening` ganha `retry()`, `reset()` e `loadError`.
- react-native: plugin de config do Expo (`app.plugin.js`) escreve `NSCameraUsageDescription`, `NSMotionUsageDescription` e `android.permission.CAMERA` no `expo prebuild`.
- web: `mount` avisa, fora de produção, quando o contêiner não tem altura (a jornada não aparece); opção `quiet` desliga o aviso.
- Coleção Postman da API em `postman/payzu-onboarding.postman_collection.json`, escrita do contrato: uma pasta por área, exemplo em cada rota e a troca de token que grava o token usado pelas outras.
- Exemplos oficiais em `examples/`: backend (Node), página hospedeira (web) e app Expo.
- Arquivos da proposta (`listProposalFiles`) trazem `owner`: de quem é cada arquivo (a pessoa, titular, quem preencheu ou sócio, ou a empresa), com documento e nome.
- Consulta da proposta pelo corpo: `POST /v1/proposals/lookup` (operação `lookupProposal`, pedido `LookupProposalRequest`) recebe no corpo o mesmo identificador da consulta pela query (`id`, `clientCode` ou `taxId`) e responde o mesmo detalhe, com os mesmos erros, para o CPF ou CNPJ não ir na URL, que logs de acesso gravam inteira. Entra nos tipos e nos clientes gerados de todas as linguagens. No Node.js, `proposals.get({ taxId })` envia o documento no corpo do POST. O ID e o código do cliente usam GET.
- Callback `proposal.kyc_revoked`: o KYC de uma proposta aprovada foi revogado (o do titular ou, na empresa, o de um sócio), da aprovação ou dos dados pedidos depois dela; a proposta segue `APPROVED` (o status dela vem em `proposal`; `data` traz só `reasons`, com código e descrição de cada motivo), e chega uma vez por proposta. Entra em `CallbackEnvelope`, nos tipos e nos clientes gerados de todas as linguagens e é aceito pelos verificadores de callback.
- Verificadores de callback de todas as linguagens aceitam evento que a versão não conhece: assinatura, janela de tempo e envelope (`id`, `event`, `occurredAt` em data e hora RFC 3339, `attempt`, `proposal`) conferidos como sempre, e o evento volta sem tipo, com `data` como chegou, para o integrador ignorar e responder 2xx (eventos novos podem chegar a qualquer momento). Evento conhecido com corpo fora do formato segue recusado, com a mesma régua em todas as linguagens: cada motivo (`reasons[]`) com `code` em texto e `description` em texto ou nula, e cada etapa (`steps[]`) em texto. Node: `UnknownCallbackEnvelope` e `isKnownCallback`; Python: `UnknownCallback`; Go: `Callback.Unknown`; Java: `UnknownCallback` em `getActualInstance()`; PHP: `UnknownCallback`; Ruby: `PayZu::Onboarding::Callbacks::UnknownCallback`.
- Callback `account_opening.delivered`: o tenant que provisiona a própria credencial na conta recebe, quando a conta é aberta num banco parceiro, `data.bankReference` (chave do cadastro no banco) e `data.account` (`providerAccountId`, sempre preenchido, e `branch` e `accountNumber`, vazios quando o banco não os informou). Entra em `CallbackEnvelope`, nos tipos e nos clientes gerados de todas as linguagens e é aceito pelos verificadores de callback; nenhuma consulta traz esses dados. A operação da PayZu pode mandar uma segunda via, com `id` novo e o mesmo `data`: neste evento, decida pela conta (`data.account.providerAccountId`), não só pelo `id`.

### Mudanças incompatíveis

- Valores só da operação da PayZu saíram do contrato: a proposta cujo link a PayZu enviou chega como `CREATED` (antes, `LINK_SENT`) em toda leitura e no callback; `status=CREATED` na lista também acha essas propostas, e `status=LINK_SENT` é recusado como qualquer status desconhecido (`400 validation_failed`, "Status desconhecido."). As etapas `INFO`, `FORM` e `DECISION` (configuração da jornada) não aparecem mais em `steps[]` da consulta e do rastro nem em `data.steps` do callback `proposal.waiting_data`, e o `currentStep` do rastro é a primeira etapa aberta entre as listadas. Os tipos gerados de todas as linguagens deixam de ter esses valores.
- Criação da jornada embutida: antes (0.1.0), `proposals.create({ ..., journey: { delivery: 'EMBEDDED', onboardingTemplateKey }, embed })`; agora, `proposals.create({ ..., embed })`: `embed` presente é o que torna a jornada embutida. `journey` (inclusive `journey.delivery`) e `variables` saíram do contrato do integrador e são recusados com `400 validation_failed` (`unrecognized_keys`), então a 0.1.0 recebe esse 400 na criação embutida. As respostas de criação e de `issueLink` trazem `delivery` e os dois links sempre presentes e anuláveis (`journeyUrl` na jornada por link, `embedUrl` na embutida; o outro é `null`).
- Consulta da proposta: antes, `proposals.get(id)` (`GET /v1/proposals/{id}`) e `proposals.search({ taxId })` (`POST /v1/proposals/search`, uma página); agora, uma consulta só, `proposals.get({ id })`, `proposals.get({ clientCode })` ou `proposals.get({ taxId })` (`GET /v1/proposals/lookup`, operação `getProposal`), sempre com exatamente um identificador e a resposta do detalhe; por `taxId`, a proposta mais recente do documento. No Node.js, a chamada `get(id)` continua aceita e `get({ taxId })` usa o POST. Nenhuma: `404 proposal_not_found`; nenhum ou mais de um identificador: `400 validation_failed` (os SDKs recusam antes de chamar). `search` e as duas rotas antigas saíram, sem alias. Nas outras linguagens: Python `get(id=…)`, `get(client_code=…)` ou `get(tax_id=…)`; Go `Get(ctx, onboarding.ProposalLookup{ID: …})` (ou `ClientCode`, `TaxID`); Java `get(ProposalLookup.byId(…))` (ou `byClientCode`, `byTaxId`); PHP `get(id: …)` (ou `clientCode:`, `taxId:`); Ruby `get(id: …)` (ou `client_code:`, `tax_id:`).
- Listagem: antes, `proposals.list` filtrava por `status`, `type`, `clientCode`, `createdFrom` e `createdTo`; agora, só `limit`, `cursor` e `status` (um ou vários), mais novas primeiro. Os outros filtros são recusados com `400 validation_failed` (`unrecognized_keys`).
- Resposta da proposta (criação, link, consulta, lista, cancelamento e `proposal` do callback): saem `origin` e `verification`. O andamento da análise está em `status`, `submittedAt` e `decidedAt`.
- Tagueamento (`proposals.journey`): antes, também `devices` (navegador e IP do titular) e `events`; agora, só `proposalId`, `status`, `currentStep` e `steps` (etapa, tipo, posição, status, início e fim). Os tipos `ProposalJourneyDevicesInner`, `ProposalJourneyEventsInner`, `ProposalCreatedVerification` e `SearchProposalsRequest` saíram dos clientes gerados.
- Contrato: `prefill.terms.accepted` passa a ser o literal `true` (a API já recusava `false`), e os inteiros `version`, `attempt`, `expectedVersion`, `position` e `sizeBytes` ganham os limites de inteiro seguro (±9007199254740991) nos modelos gerados.
- node: `baseUrl` precisa ser https (http só em `localhost`, `127.0.0.1` e `::1`); antes qualquer URL era aceita.
- java: os modelos gerados não têm mais `toUrlQueryString`: nenhuma rota recebe objeto na query, e nada no SDK o chamava.
- API: sócios com o mesmo documento duas vezes na lista (`members`, na etapa ou no `prefill`) passam a ser `400 validation_failed` em `members.<posição>.taxId`; antes eram aceitos.
- node: `CallbackEnvelope` passa a ser a união do contrato por `event` (`data` tipado por evento); `verifyCallback` devolve evento que a versão não conhece como `UnknownCallbackEnvelope`, que `isKnownCallback` separa antes do `switch` em `event`.
- node: `proposals.list` recebe `status` como array (`status: ['IN_ANALYSIS']`); um valor só continua aceito pela API.
- Contrato: schemas de pedido trocam o sufixo `Dto` por `Request` (`CreateProposalRequest`…), tags ficam em ASCII (`Proposals`, `OAuth` e `TenantSettings`, com `x-displayName` em português) e quem importava os tipos pelo nome do schema precisa ajustar.
- react-native: `AccountOpeningView` passa a ser um componente com ref (`forwardRef`); quem a tipava como função precisa ajustar. `viewProps` do hook traz `onLoadError`.
- Contrato: os SDKs ficam só com o que o integrador usa: troca de token, chaves, propostas (`create`, `list`, `get`, `journey`, `files`, `issueLink`, `cancel`) e o cadastro da jornada embutida (`settings.embed`, `settings.updateEmbed`). Passam a ser só do console da PayZu e saem dos SDKs, com os tipos que só serviam a eles:
  - rotas: preenchimento da jornada pelo backend (`saveStep`, `skipStep`, `reopenStep`, `lookup`, `inviteMember`, `startFaceSession`, `completeFaceSession`, `registerDocument`, `confirmDocument`, `submit`), `sendLink`, a abertura de conta inteira (`accountOpening`), a configuração de callbacks (`settings.callbacks`, `settings.updateCallbacks`) e o catálogo de motivos (`catalogs.reasonCodes`);
  - campos: `journey` e `variables` na criação, `origin`, `verification`, `journey`, `variables` e `lookups` da proposta, `devices` e `events` do tagueamento;
  - filtros `accountOpeningStatus`, `type`, `clientCode`, `createdFrom` e `createdTo` da listagem, `actor` da troca de token (`Actor` nos SDKs) e o callback `account_opening.updated`.

### Outras mudanças

- Os SDKs de backend (Node, Python, Go, Java, PHP e Ruby) recusam URL base que não seja https, também quando ela é trocada depois da criação do cliente (Node, Python, Go e Java expõem o cliente gerado): fora do próprio computador o ID token e o token da API só saem por TLS, e http fica liberado apenas para `localhost`, `127.0.0.1` e `::1` (testes e API local).
- Os SDKs de backend testam todo exemplo de resposta do contrato contra os próprios modelos (Python, Go, Java, PHP e Ruby).
- O destino da jornada embutida (`embed` na criação e em `issueLink`) é um schema nomeado, `ProposalEmbed`, e um tipo só em todas as linguagens (Go, Java, PHP, Python e Ruby: `ProposalEmbed` no lugar de `CreateProposalRequestEmbed` e `IssueLinkRequestEmbed`; Node: `components['schemas']['ProposalEmbed']`). A regra segue a mesma: `origin` ou `host = app`, um dos dois, e `returnUrl` só com `host`.
- Python, PHP e Ruby recusam, antes de sair, chave de corpo que o contrato não conhece, com o caminho dela (o código gerado a descartaria em silêncio); PHP e Ruby recusam também valor fora do tipo declarado (lista em campo de texto, `true` em número), que o código gerado converteria.
- A camada tipada dos SDKs de backend sai do `openapi.json` pelo openapi-generator (`yarn generate:clients`, jar fixado por versão e SHA-256, sem dependência npm), só na pasta `generated/` de cada pacote; a CI confere que o código commitado bate com o contrato.
- Mapas de origem e `src/` publicados nos três pacotes; o pacote React Native deixa de importar um caminho interno de `react-native-webview`.
- READMEs reescritos: requisitos, permissões por plataforma, estados, erros, Expo Go, problemas comuns, sandbox e versões suportadas.
- `closed { reason: 'expired' }` documentado como proposta vencida (`issueLink` responde `410`; o backend cria proposta nova); link novo pede o código de novo.
- Lint (ESLint + Prettier) e versão única nos três pacotes.
- react-native, iOS e Android recusam `embedUrl` fora de HTTPS (HTTP só em `localhost`/`127.0.0.1`, para a API local); no React Native o `useAccountOpening` devolve `status: 'error'` em vez de montar a view.

## 0.1.0

Primeira versão pública: `@payzu/onboarding` (Node), `@payzu/onboarding-web` (iframe) e `@payzu/onboarding-react-native` (WebView).
