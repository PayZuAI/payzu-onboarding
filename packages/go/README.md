# payzu-onboarding (Go)

Use o SDK no servidor para criar propostas, acompanhar a análise e verificar callbacks. Guarde as credenciais no servidor. Entregue o link da jornada apenas ao cliente autenticado.

## Instalação

Use Go 1.23 ou superior. Na pasta do seu módulo, execute o comando abaixo. O SDK usa apenas a biblioteca padrão.

```sh
go get github.com/PayZuAI/payzu-onboarding/packages/go@v0.2.0
```

## Consultar uma proposta

No [sandbox](https://docs.payzu.com.br/docs/onboarding/primeiros-passos), defina `PAYZU_ONBOARDING_AUDIENCE` com o identificador da organização, `PAYZU_ONBOARDING_TOKEN` com o `access_token` da API e `PAYZU_PROPOSAL_ID` com o ID que você guardou na criação.

```go
package exemplo

import (
	"context"
	"os"

	onboarding "github.com/PayZuAI/payzu-onboarding/packages/go"
)

func consultarStatus(ctx context.Context) (string, error) {
	api, err := onboarding.New(onboarding.Options{
		BaseURL:  "https://api.sandbox.abrirconta.payzu.com.br",
		Audience: os.Getenv("PAYZU_ONBOARDING_AUDIENCE"),
		Auth:     onboarding.StaticToken{Source: onboarding.Token(os.Getenv("PAYZU_ONBOARDING_TOKEN"))},
	})
	if err != nil {
		return "", err
	}
	proposta, err := api.Proposals.Get(ctx, onboarding.ProposalLookup{ID: os.Getenv("PAYZU_PROPOSAL_ID")})
	if err != nil {
		return "", err
	}
	return proposta.Status, nil
}
```

Use o status da proposta para atualizar seu sistema. O retorno do site ou app, por si só, não confirma a aprovação.

| Segundo argumento de `api.Proposals.Get`             | Resultado                                                   |
| ---------------------------------------------------- | ----------------------------------------------------------- |
| `onboarding.ProposalLookup{ID: proposta.Id}`         | Proposta com o ID que a PayZu devolveu na criação.          |
| `onboarding.ProposalLookup{ClientCode: "erp:4471"}`  | Proposta com o código que você enviou na criação.           |
| `onboarding.ProposalLookup{TaxID: "11222333000181"}` | Proposta mais recente do CPF ou CNPJ, com ou sem pontuação. |

Informe exatamente um identificador por consulta. Se omitir o identificador ou combinar campos, o SDK retorna `KindInvalidRequest` antes de chamar a API. Se a proposta não existir, a API responde `404` com `proposal_not_found`.

Com `id` ou `clientCode`, o SDK usa `GET /v1/proposals/lookup`. Escolha um código sem dados pessoais, pois ele aparece na URL. Para consultar por documento, o SDK envia `taxId` apenas no corpo de `POST /v1/proposals/lookup`. Evite registrar corpos de requisição e resposta.

## Criar e acompanhar

Escolha um `clientCode` único por proposta. Se uma tentativa falhar sem resposta, repita o mesmo corpo com o mesmo código. Se a proposta já existir, a API a devolve sem gerar outro link. A API recusa o mesmo código com dados diferentes.

Os tipos de entrada e saída ficam no pacote `generated`. Passe o cliente já configurado para a função.

```go
package exemplo

import (
	"context"

	onboarding "github.com/PayZuAI/payzu-onboarding/packages/go"
	"github.com/PayZuAI/payzu-onboarding/packages/go/generated"
)

func criar(ctx context.Context, api *onboarding.Client) (*generated.ProposalCreated, error) {
	return api.Proposals.Create(ctx, generated.CreateProposalRequest{
		ClientCode: "erp:4471",
		Type:       "COMPANY",
		TaxId:      "11222333000181",
		Contact:    generated.PtrString("5511999990000"),
	})
}
```

Confira o erro antes de ler `GetJourneyUrl()` na resposta.

Guarde o ID e proteja o link. A consulta não devolve a URL. Se perder o link, use `api.Proposals.IssueLink(ctx, criada.Id, generated.IssueLinkRequest{})`. O anterior deixa de funcionar.

Para listar propostas em análise ou com pendências, use `api.Proposals.List(ctx, onboarding.ListOptions{Status: []string{"IN_ANALYSIS", "WAITING_DATA"}, Limit: 20})`. A API ordena da mais recente para a mais antiga. Se houver outra página, use `GetNextCursor()` como cursor da próxima consulta.

| Recurso     | Métodos                                                            |
| ----------- | ------------------------------------------------------------------ |
| `Proposals` | `Create`, `List`, `Get`, `Journey`, `Files`, `IssueLink`, `Cancel` |
| `Settings`  | `Embed`, `UpdateEmbed`                                             |

## Jornada embutida

Cadastre as origens do site e os endereços de retorno do app com uma conta autorizada para `settings:read` e `settings:write`. A atualização substitui as duas listas. Leia os destinos atuais e acrescente os novos sem duplicar entradas.

No mesmo pacote do exemplo anterior, use os mesmos imports. Cadastre os destinos uma vez e chame `criarEmbutida` quando o cliente iniciar o cadastro.

```go
func incluirDestino(atuais []string, novo string) []string {
	vistos := make(map[string]bool)
	destinos := make([]string, 0, len(atuais)+1)
	for _, destino := range append(atuais, novo) {
		if !vistos[destino] {
			vistos[destino] = true
			destinos = append(destinos, destino)
		}
	}
	return destinos
}

func cadastrarDestinos(ctx context.Context, api *onboarding.Client) error {
	atual, err := api.Settings.Embed(ctx)
	if err != nil {
		return err
	}
	_, err = api.Settings.UpdateEmbed(ctx, generated.UpdateEmbedSettingsRequest{
		AllowedOrigins: incluirDestino(atual.AllowedOrigins, "https://app.suaempresa.com.br"),
		ReturnUrls:     incluirDestino(atual.ReturnUrls, "suaempresa://abertura"),
	})
	return err
}

func criarEmbutida(ctx context.Context, api *onboarding.Client) (*generated.ProposalCreated, error) {
	return api.Proposals.Create(ctx, generated.CreateProposalRequest{
		ClientCode: "erp:4472",
		Type:       "PERSON",
		TaxId:      "52998224725",
		Contact:    generated.PtrString("5511999990000"),
		Embed:      &generated.ProposalEmbed{Origin: generated.PtrString("https://app.suaempresa.com.br")},
	})
}
```

Confira o erro antes de ler `GetEmbedUrl()` na resposta.

- No site, use uma origem cadastrada em `embed.origin` e abra a `embedUrl` com `@payzu/onboarding-web`.
- No app, substitua a origem por `"host": "app"` dentro de `embed` e use `@payzu/onboarding-react-native`. Na WebView, `returnUrl` é opcional. No navegador externo, use uma URL HTTPS cadastrada como Universal Link ou App Link.

Com `embed`, a resposta traz `delivery = EMBEDDED` e `embedUrl`. A PayZu não envia o link ao titular. Sem `embed`, a resposta traz `delivery = LINK` e `journeyUrl`. A modalidade fica fixa na criação. Ao emitir outro link embutido, você pode indicar outro destino autorizado.

## Autenticação

| Opção                                  | Quando usar                                                                |
| -------------------------------------- | -------------------------------------------------------------------------- |
| `onboarding.StaticToken{Source: ...}`  | Você já tem um token da API.                                               |
| `onboarding.IDToken{Source: ...}`      | Você obtém o ID token do Google por conta própria.                         |
| `onboarding.GoogleAuth{Audience: ...}` | O processo usa a conta de serviço no Google Cloud (Cloud Run, GKE ou GCE). |

Use `onboarding.Token(valor)` para uma fonte fixa ou forneça uma função `onboarding.TokenSource`.

O SDK troca o ID token do Google por um token da API e o renova antes do vencimento. Reutilize o cliente para compartilhar essa troca entre chamadas simultâneas. Se fornecer um token da API diretamente, cuide da renovação.

A audiência do ID token do Google é a que a PayZu informou para o ambiente. Já a audiência do cliente identifica a organização. Em produção, use `https://api.abrirconta.payzu.com.br` com credenciais e callbacks de produção.

## Erros

Use `errors.As` para obter um `*onboarding.Error` e trate o erro pelo campo `Code`. Confira `Kind` (`KindAPI`, `KindAuth`, `KindNetwork` ou `KindInvalidRequest`), `Status` e `RequestID`. Evite registrar `Problem`, que contém o corpo da resposta.

Se receber `proposal_expired`, crie outra proposta. Para `503 compliance_unavailable` na criação, tente novamente mais tarde com o mesmo corpo e `clientCode`.

## Callbacks

Confira a assinatura sobre os bytes recebidos antes de interpretar o JSON. O SDK recusa assinaturas inválidas, timestamps fora da janela de cinco minutos e eventos conhecidos com corpo inválido.

No seu handler HTTP, chame `verificar(w, req)`. O exemplo limita a leitura a 1 MiB. Ajuste `limiteCallback` para um valor acima do maior evento esperado.

```go
package exemplo

import (
	"io"
	"net/http"
	"os"

	onboarding "github.com/PayZuAI/payzu-onboarding/packages/go"
)

const limiteCallback = 1 << 20

func verificar(w http.ResponseWriter, req *http.Request) (*onboarding.Callback, error) {
	req.Body = http.MaxBytesReader(w, req.Body, limiteCallback)
	body, err := io.ReadAll(req.Body)
	if err != nil {
		return nil, err
	}
	return onboarding.VerifyCallback(req.Header, body, os.Getenv("PAYZU_CALLBACK_SECRET"), onboarding.VerifyOptions{})
}
```

Confira o erro antes de usar o evento. Apenas uma variante vem preenchida, como `CallbackProposalDecided` ou `Unknown` para eventos novos. Ajuste a janela de tempo com `VerifyOptions.Tolerance`.

Ignore eventos desconhecidos com assinatura válida e responda com HTTP 2xx. Descarte repetições pelo `id` do evento. Em `account_opening.delivered`, guarde os dados da conta na primeira entrega e confira também `data.account.providerAccountId`. Uma segunda via tem outro `id` e os mesmos dados. Consulte os [eventos e seus campos](https://docs.payzu.com.br/docs/onboarding/callbacks-eventos).

## Desenvolvimento

```sh
test -z "$(gofmt -l .)" && go vet ./... && go test -race ./...
```

`generated/` sai do contrato (`node scripts/generate-clients.mjs` na raiz do workspace, que também roda o `gofmt`) e nunca é editado à mão.
