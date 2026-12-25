# PayZu Onboarding

Use um SDK no servidor para criar propostas e acompanhar a análise. Para mostrar o cadastro dentro do seu produto, escolha também um SDK de página ou de app.

[Guia de integração e exemplos](https://docs.payzu.com.br/sdks/onboarding) · [OpenAPI](openapi.yaml) · [Postman](postman/payzu-onboarding.postman_collection.json) · [Versões](https://github.com/PayZuAI/payzu-onboarding/releases)

IA: leia o [AGENTS.md](AGENTS.md).

## No servidor

| Linguagem                       | Como instalar                                                   |
| ------------------------------- | --------------------------------------------------------------- |
| [Node.js 20+](packages/node)    | `npm install @payzu/onboarding@0.4.0`                           |
| [Python 3.10+](packages/python) | `python -m pip install payzu-onboarding`                        |
| [Go 1.23+](packages/go)         | `go get github.com/PayZuAI/payzu-onboarding/packages/go@v0.4.0` |
| [Java 11+](packages/java)       | No Maven Central: `br.com.payzu:payzu-onboarding:0.4.0`.        |
| [PHP 8.1+](packages/php)        | `composer require payzu/onboarding`                             |
| [Ruby 3.1+](packages/ruby)      | `gem install payzu-onboarding`                                  |

1. [Obtenha o token de acesso](https://docs.payzu.com.br/docs/onboarding/autenticacao).
2. [Crie uma proposta](https://docs.payzu.com.br/docs/onboarding/embutida-criar-proposta). Guarde o `id` no servidor. Se quiser abrir a jornada dentro do seu produto, envie `embed` na criação.
3. [Consulte o andamento](https://docs.payzu.com.br/docs/onboarding/consultar-proposta) com um identificador por vez. Para `id` ou `clientCode`, os SDKs usam `GET /v1/proposals/lookup`. Para `taxId`, usam `POST /v1/proposals/lookup` com CPF ou CNPJ no corpo. Assim o documento fica fora da URL.

## Na página ou no app

Envie ao cliente a `embedUrl` recebida do servidor. Mantenha o token de acesso no servidor e não grave o link em logs. Para uma página, cadastre a origem HTTPS e informe `embed.origin`. Para um app, use `embed.host` igual a `app` e, se precisar de retorno, informe a `embed.returnUrl` cadastrada.

| Plataforma                            | Como instalar                                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Web e React](packages/web)           | `npm install @payzu/onboarding-web@0.4.0`                                                                                                        |
| [React Native](packages/react-native) | `npm install @payzu/onboarding-react-native@0.4.0 react-native-webview`                                                                          |
| [iOS 15+](ios)                        | No Xcode, adicione `https://github.com/PayZuAI/payzu-onboarding.git` com a versão exata `0.4.0` e selecione `PayZuOnboarding`.                   |
| [Android 7+](android)                 | Adicione o repositório Maven abaixo. Para Views, use `br.com.payzu:onboarding:0.4.0`. Para Compose, use `br.com.payzu:onboarding-compose:0.4.0`. |

Ao fechar a tela, peça ao servidor que consulte a proposta pelo ID salvo. [Eventos de interface](https://docs.payzu.com.br/docs/onboarding/embutida-eventos) indicam o que aconteceu na tela. Confirme a decisão pela API ou por um callback assinado.

### Repositório Maven para Android

Em `settings.gradle.kts`, acrescente o bloco `maven` aos repositórios do projeto. Mantenha os repositórios das demais dependências.

```kotlin
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven {
            url = uri("https://raw.githubusercontent.com/PayZuAI/payzu-onboarding/0.4.0/maven/")
            content {
                includeModule("br.com.payzu", "onboarding")
                includeModule("br.com.payzu", "onboarding-compose")
            }
        }
    }
}
```

Os hashes dos arquivos estão em [SHA256SUMS](SHA256SUMS).

## Teste pelo Postman

Importe a coleção e preencha `audience` e `idToken`. Execute a troca de token, crie a proposta e copie o `id` para `proposalId` antes de consultar o andamento.

Licença [MIT](LICENSE).
