# PayZu Onboarding para Java

No servidor, use Java 11 ou superior para criar propostas de abertura de conta, iniciar autenticações faciais, acompanhar a análise e verificar callbacks. Você pode entregar a jornada por link ou abrir o cadastro dentro do seu site ou app.

## Instalação

O repositório Maven da PayZu é público. Use a mesma versão na URL e na dependência.

### Gradle

Em `settings.gradle.kts`, inclua o repositório no bloco de dependências do projeto.

```kotlin
dependencyResolutionManagement {
  repositories {
    mavenCentral()
    maven {
      url = uri("https://raw.githubusercontent.com/PayZuAI/payzu-onboarding/0.3.0/maven/")
      content { includeModule("br.com.payzu", "payzu-onboarding") }
    }
  }
}
```

Em `build.gradle.kts`, adicione o SDK.

```kotlin
dependencies {
  implementation("br.com.payzu:payzu-onboarding:0.3.0")
}
```

### Maven

No `pom.xml`, inclua o repositório e a dependência em `<project>`. Se já houver blocos `<repositories>` e `<dependencies>`, acrescente os elementos a eles.

```xml
<repositories>
  <repository>
    <id>payzu-onboarding</id>
    <url>https://raw.githubusercontent.com/PayZuAI/payzu-onboarding/0.3.0/maven/</url>
    <snapshots><enabled>false</enabled></snapshots>
  </repository>
</repositories>

<dependencies>
  <dependency>
    <groupId>br.com.payzu</groupId>
    <artifactId>payzu-onboarding</artifactId>
    <version>0.3.0</version>
  </dependency>
</dependencies>
```

## Consultar uma proposta

No servidor, configure `PAYZU_ONBOARDING_TOKEN` com o token de acesso do sandbox, `PAYZU_ONBOARDING_AUDIENCE` com o identificador da sua organização e `PAYZU_PROPOSAL_ID` com o ID devolvido ao criar a proposta.

Salve este exemplo em `src/main/java/Consulta.java`. Execute a classe `Consulta` no seu projeto para ver o status da proposta.

```java
import br.com.payzu.onboarding.AccountOpening;
import br.com.payzu.onboarding.Auth;
import br.com.payzu.onboarding.ProposalLookup;

public class Consulta {
  public static void main(String[] args) {
    AccountOpening api =
        AccountOpening.builder()
            .baseUrl("https://api.sandbox.abrirconta.payzu.com.br")
            .audience(System.getenv("PAYZU_ONBOARDING_AUDIENCE"))
            .auth(Auth.staticToken(System.getenv("PAYZU_ONBOARDING_TOKEN")))
            .build();

    String id = System.getenv("PAYZU_PROPOSAL_ID");
    var proposal = api.proposals().get(ProposalLookup.byId(id));
    System.out.println(proposal.getStatus());
  }
}
```

Escolha um identificador por consulta. Cada chamada devolve uma única `ProposalDetail`.

| O que você tem                    | Chamada                                                  | Como o SDK consulta                                                                                        |
| --------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| ID da proposta                    | `api.proposals().get(ProposalLookup.byId(id))`           | `GET /v1/proposals/lookup?id=...`                                                                          |
| Código enviado na criação         | `api.proposals().get(ProposalLookup.byClientCode(code))` | `GET /v1/proposals/lookup?clientCode=...`                                                                  |
| CPF ou CNPJ, com ou sem pontuação | `api.proposals().get(ProposalLookup.byTaxId(document))`  | Envia apenas `taxId` no corpo de `POST /v1/proposals/lookup` e devolve a proposta mais recente do titular. |

O SDK recusa valores nulos ou em branco antes de chamar a API. Se a busca não encontrar a proposta, trate `AccountOpeningException` com `getStatus() == 404` e `getCode()` igual a `proposal_not_found`.

## Criar e listar propostas

Reutilize o cliente `api` do exemplo anterior. Importe `br.com.payzu.onboarding.ProposalsResource`, os modelos de `br.com.payzu.onboarding.generated.model` e `java.util.List`.

```java
ProposalCreated created =
    api.proposals()
        .create(
            new CreateProposalRequest()
                .clientCode("conta:42:1")
                .type(CreateProposalRequest.TypeEnum.COMPANY)
                .taxId("12345678000195")
                .contact("5511999990000"));

ProposalsResource.ListQuery query =
    new ProposalsResource.ListQuery().status(List.of("IN_ANALYSIS", "WAITING_DATA")).limit(20);
ProposalPage page = api.proposals().list(query);
if (page.getNextCursor() != null) {
  ProposalPage next = api.proposals().list(query.cursor(page.getNextCursor()));
}
```

Guarde `created.getId()` para acompanhar esta tentativa. Escolha um `clientCode` único por tentativa e sem dados pessoais, pois o código pode aparecer na URL de consulta. Repetir o mesmo corpo com esse código devolve a proposta existente sem o link. Mudar os dados e manter o código gera `409 client_code_conflict`.

Na primeira criação, entregue `created.getJourneyUrl()` ao titular. Evite registrar o link em logs. Se precisar de outro, use `api.proposals().issueLink(created.getId(), null)`. O link anterior deixa de funcionar.

A lista começa pelas propostas mais recentes. Para filtrar, passe um ou mais status. Preserve os filtros ao avançar com `getNextCursor()` e pare quando ele for nulo.

Os modelos Java usam `UNKNOWN_DEFAULT_OPEN_API` quando a API devolve um valor de enum que o SDK ainda não conhece.

| Recurso                 | Métodos                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| `proposals()`           | `create`, `list`, `get`, `journey`, `files`, `issueLink`, `cancel` |
| `faceAuthentications()` | `create`, `list`, `get`                                            |
| `settings()`            | `embed`, `updateEmbed`, `domain`, `updateDomain`, `deleteDomain`   |

## Jornada embutida

Use `embed` para abrir o cadastro na sua página ou app. A API devolve `delivery = EMBEDDED` e `embedUrl`. O titular não recebe o link por mensagem.

Cadastre os destinos com uma conta autorizada para `settings:read` e `settings:write`. A atualização troca as duas listas inteiras. Antes de gravar, leia os valores atuais e acrescente os novos sem repetir os existentes.

```java
var current = api.settings().embed();
var origins = new java.util.LinkedHashSet<>(current.getAllowedOrigins());
var returns = new java.util.LinkedHashSet<>(current.getReturnUrls());
origins.add("https://app.suaempresa.com.br");
returns.add("suaempresa://abertura");
api.settings()
    .updateEmbed(
        new UpdateEmbedSettingsRequest()
            .allowedOrigins(List.copyOf(origins))
            .returnUrls(List.copyOf(returns)));
ProposalCreated embedded =
    api.proposals()
        .create(
            new CreateProposalRequest()
                .clientCode("conta:42:2")
                .type(CreateProposalRequest.TypeEnum.COMPANY)
                .taxId("12345678000195")
                .contact("5511999990000")
                // Para o app: host(ProposalEmbed.HostEnum.APP) e, opcional, returnUrl cadastrada.
                .embed(new ProposalEmbed().origin("https://app.suaempresa.com.br")));
// Entregue embedded.getEmbedUrl() à página ou ao app somente na primeira criação.
```

Na página, informe em `embed.origin` uma origem de `allowedOrigins`. No app, use `host: app` e, se quiser receber o retorno, escolha uma `embed.returnUrl` de `returnUrls`. Para trocar o destino, emita um novo link com `issueLink(id, new IssueLinkRequest().embed(...))`. O anterior deixa de abrir. Entregue a nova `embedUrl` ao [SDK da página ou do app](https://docs.payzu.com.br/sdks/onboarding).

## Autenticação facial

Confira pela face a identidade de quem já é seu cliente, sem criar proposta. A credencial precisa do escopo `face:write` para iniciar e de `face:read` para consultar.

```java
FaceAuthenticationCreated face =
    api.faceAuthentications()
        .create(
            new CreateFaceAuthenticationRequest()
                .externalId("login:8842")
                .taxId("52998224725")
                .embed(new FaceAuthenticationEmbed().origin("https://app.suaempresa.com.br")));
String link = face.getCaptureUrl().toString();
```

Entregue a `capture_url` pela sessão autenticada do cliente e mantenha o link fora de logs. Ele vale até `expires_at`. Na página, abra com `mountFaceVerification`, de `@payzu/onboarding-web`. No app, com `FaceVerificationView`, dos SDKs de React Native, iOS e Android.

| Onde a captura abre               | O que enviar                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Por link, no navegador do cliente | Nada em `embed`.                                                                                             |
| Dentro do seu app                 | `embed.host` igual a `app` e, para mostrar **Voltar ao app**, `embed.return_url` cadastrada em `returnUrls`. |
| Dentro da sua página              | `embed.origin` com uma origem cadastrada em `allowedOrigins`.                                                |

- Escolha um `external_id` por tentativa. Enquanto ela está aberta, repetir o mesmo corpo devolve uma `capture_url` nova, e a anterior deixa de abrir. Mudar os dados ou repetir uma tentativa encerrada gera `409 face_authentication_conflict`.
- Com `company_tax_id`, a tentativa só é aprovada se a pessoa for sócia ou administradora da empresa.
- O resultado chega no callback `face_authentication.updated`, que traz `face_authentication` no lugar de `proposal`. Você também pode consultar com `api.faceAuthentications().get(face.getId())`. O `status` termina em `approved`, `rejected`, `expired` ou `canceled`. A tela fechada, por si só, não confirma a aprovação.

## Domínio próprio

Os links da abertura de conta e da autenticação facial podem sair no endereço da sua empresa. Peça um subdomínio seu com uma conta autorizada para `settings:write` e crie no DNS o CNAME que a resposta traz, sem proxy nem CDN na frente.

```java
DomainSettings settings =
    api.settings().updateDomain(new UpdateTenantDomainRequest().host("conta.suaempresa.com.br"));
var record = settings.getPending().getRecord(); // getType(), getName() e getValue()
```

O serviço confere o registro, emite o certificado e passa a gerar os links nesse domínio. Você não muda nada na criação, na página nem no app. Até lá, os links saem no endereço em uso. `api.settings().domain()` mostra o domínio ativo, o que está em ativação e, em `pending.problem`, o que falta. Mantenha o CNAME enquanto houver link enviado. Para voltar ao endereço padrão, use `api.settings().deleteDomain()`.

## Autenticação

Use `https://api.sandbox.abrirconta.payzu.com.br` para testes e `https://api.abrirconta.payzu.com.br` em produção. Mantenha as credenciais no servidor. A conta de serviço precisa de autorização da PayZu para a organização informada em `audience`.

Se usar `Auth.google()`, adicione `com.google.auth:google-auth-library-oauth2-http:1.39.1` ao projeto. Para `Auth.idToken(...)`, peça ao Google um ID token com a audiência indicada pela PayZu para o ambiente. O valor de `aud` é `https://api.sandbox.abrirconta.payzu.com.br` no sandbox e `https://api.abrirconta.payzu.com.br` em produção, sem barra final. Em `audience` do SDK, mantenha o ID da organização.

| `auth`                  | Quando                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `Auth.google()`         | O processo roda com a conta de serviço (Application Default Credentials: Google Cloud ou `gcloud` local). |
| `Auth.idToken(...)`     | Você já tem um ID token Google (ou um `Supplier<String>` que devolve um).                                 |
| `Auth.staticToken(...)` | Você já tem um token da própria API.                                                                      |

O ID token é trocado pelo token da API (RFC 8693) e guardado até um minuto antes de vencer; chamadas simultâneas fazem uma troca só. `scopes(...)` limita os escopos pedidos.

## Erros

Toda recusa é `AccountOpeningException` (não verificada) com `getKind()` (`API`, `AUTH`, `NETWORK`, `INVALID_REQUEST`), `getStatus()`, `getCode()` (estável: decida por ele), `getRequestId()` e `getProblem()` (o corpo como a API mandou).

```java
try {
  api.proposals().issueLink(proposalId, null);
} catch (AccountOpeningException error) {
  if ("proposal_expired".equals(error.getCode())) createNewProposal();
  else throw error;
}
```

## Callbacks

Verifique sobre o corpo cru, antes de qualquer parse. O envelope traz o evento no tipo dele:

```java
CallbackEnvelope envelope = Callbacks.verify(headers, body, System.getenv("PAYZU_CALLBACK_SECRET"));
if (envelope.getActualInstance() instanceof CallbackProposalDecided) {
  CallbackProposalDecided decided = (CallbackProposalDecided) envelope.getActualInstance();
  decide(decided.getProposal().getId(), decided.getData().getStatus());
}
```

`headers` é um `Map<String, List<String>>` (o do `HttpServletRequest` ou do seu framework) e `body`, os bytes como chegaram. Eventos novos podem chegar a qualquer momento: o que esta versão não conhece volta em `getActualInstance()` como `UnknownCallback` (assinatura e envelope conferidos, `getEvent()` como chegou e `getData()` num `Map` sem tipo); ignore os que não conhece e responda 2xx. Assinatura que não confere, timestamp com mais de 5 minutos (a outra sobrecarga recebe a tolerância e o relógio) e evento conhecido com corpo fora do formato dele são recusados com `INVALID_REQUEST`. A mesma entrega pode chegar mais de uma vez: decida pelo `id` do evento.

## Sandbox

No sandbox, a API simula a análise e o envio de mensagens. Consulte os [documentos de teste e os resultados esperados](../node/README.md#sandbox).

## Desenvolvimento

```sh
mvn spotless:check verify
```

`src/main/java/br/com/payzu/onboarding/generated` sai do contrato (`node scripts/generate-clients.mjs` na raiz do workspace) e nunca é editado à mão.
