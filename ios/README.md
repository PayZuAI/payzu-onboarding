# PayZu Onboarding para iOS

Abra o cadastro dentro do app com `AccountOpeningView` (SwiftUI) ou `AccountOpeningViewController` (UIKit), e a verificação facial com `FaceVerificationView` ou `FaceVerificationViewController`. A tela usa `WKWebView` para capturar o documento e a selfie. Seu servidor cria a proposta e confirma o resultado pela API ou por callback.

## Instalação com Swift Package Manager

Use iOS 15 ou superior, Xcode 16 ou superior e uma ferramenta compatível com Swift 6. O pacote não exige outras bibliotecas.

No Xcode, abra **File > Add Package Dependencies**, informe `https://github.com/PayZuAI/payzu-onboarding.git` e escolha a versão exata `0.4.0`. Adicione o produto `PayZuOnboarding` ao alvo do app.

Se o projeto usa `Package.swift`, inclua a dependência no pacote.

```swift
.package(url: "https://github.com/PayZuAI/payzu-onboarding.git", exact: "0.4.0")
```

Adicione o produto às dependências do alvo.

```swift
.product(name: "PayZuOnboarding", package: "payzu-onboarding")
```

## Permissões no Info.plist

```xml
<key>NSCameraUsageDescription</key>
<string>Usamos a câmera para fotografar seu documento e tirar sua selfie na abertura de conta.</string>
<key>NSMotionUsageDescription</key>
<string>Usamos os sensores de movimento para orientar a captura do documento.</string>
```

Sem `NSCameraUsageDescription`, a tela mostra `cameraUsageDescriptionMissing` antes de abrir a câmera. O microfone é opcional. Para permitir o uso com `CapturePermission.automatic`, inclua também `NSMicrophoneUsageDescription`.

## Prepare o cadastro no servidor

1. Para exibir **Voltar ao app**, [cadastre o endereço de retorno](https://docs.payzu.com.br/docs/onboarding/embutida-paginas-e-apps) em `returnUrls` no ambiente da proposta. A atualização substitui a lista inteira. Preserve as entradas existentes.
2. [Crie a proposta](https://docs.payzu.com.br/docs/onboarding/embutida-criar-proposta) com `embed.host` igual a `app`. No exemplo abaixo, envie também `embed.returnUrl` com a URL cadastrada, como `exemplo://abertura-de-conta`. A WebView intercepta esse endereço e chama `onReturn`. Sem `returnUrl`, o cadastro abre sem esse botão.
3. Entregue a `embedUrl` pela sessão autenticada do cliente. Mantenha a credencial da PayZu no servidor. Não grave o link em logs, relatórios de uso ou gravações de tela.

## Mostre o cadastro com SwiftUI

Use a `embedUrl` recebida do servidor como `URL`. Implemente `fecharEConsultar` para sair da tela e pedir ao servidor que [consulte a proposta da sessão](https://docs.payzu.com.br/docs/onboarding/consultar-proposta). O endereço de retorno pode trazer `proposalId` e `status`. A decisão deve vir do servidor.

```swift
import PayZuOnboarding
import SwiftUI

struct Cadastro: View {
  let embedURL: URL
  let fecharEConsultar: () -> Void

  var body: some View {
    AccountOpeningView(
      session: AccountOpeningSession(url: embedURL),
      onEvent: { _ in },
      onReturn: { _ in fecharEConsultar() }
    )
  }
}
```

Reserve a tela inteira para a captura. Quando seu servidor emitir um novo link, atualize `embedURL`. A mudança de sessão carrega a nova página. A tela já mostra o carregamento e a opção de tentar outra vez em caso de falha. Para personalizá-los, use os parâmetros `loading` e `failure`.

No UIKit, crie `AccountOpeningViewController(session:)` e implemente `AccountOpeningViewControllerDelegate` para receber os eventos e o retorno.

## Quando usar o controlador

Use `AccountOpeningController` se o app também gerencia a busca da sessão. Forneça `fetchSession`, chame `await present()` e observe `state`. Encaminhe os eventos e a volta para `handle(_:)` e `handleReturn(_:)`.

| Estado | Ação do app |
| --- | --- |
| `idle` ou `loading` | Mostre a opção de iniciar ou aguarde o servidor. |
| `open` | Exiba a sessão em `AccountOpeningView`. |
| `submitted` ou `decided` | Informe o envio e confirme o resultado no servidor. |
| `closed(.expired)` | A proposta venceu. O servidor precisa iniciar outra com novo `clientCode`. |
| `closed(.unavailable)` | O servidor verifica se a proposta foi encerrada ou se o link mudou. |
| `returned` | Feche a tela e consulte a proposta no servidor. |
| `failed` | Verifique a causa antes de chamar `present()` de novo. |

Chame `dismiss()` para encerrar a sessão. Uma resposta atrasada de uma abertura anterior é descartada.

## Verificação facial

Para conferir a identidade de quem já é seu cliente, o servidor inicia uma autenticação facial com `embed.host` igual a `app` e entrega a `capture_url` ao app. Não é preciso criar proposta.

```swift
import PayZuOnboarding
import SwiftUI

struct ConfirmarIdentidade: View {
  let captureURL: URL
  let fecharEConsultar: () -> Void

  var body: some View {
    FaceVerificationView(
      session: FaceVerificationSession(url: captureURL),
      onEvent: { event in
        if case .closed = event.kind { fecharEConsultar() }
      },
      onReturn: { _ in fecharEConsultar() }
    )
  }
}
```

`closed(.completed)` indica que a captura terminou, não a aprovação. Confirme o resultado no servidor pelo callback `face_authentication.updated` ou pela consulta da tentativa.

Quando o app vai para segundo plano, o SDK encerra a tentativa e entrega `closed(.canceled)`. Depois de um evento `error`, ele entrega o mesmo `closed`, mas a tentativa pode seguir aberta: o servidor a consulta antes de iniciar outra. Para tentar de novo, o servidor inicia outra com um `external_id` novo. Fechar a tela com o app aberto não encerra a tentativa: até `expires_at`, repetir a criação com o mesmo `external_id` devolve outra `capture_url`. Se o app também busca o link, use `FaceVerificationController`, com `present()`, `dismiss()`, `handle(_:)` e `handleReturn(_:)`.

## Eventos da página

Os [eventos](https://docs.payzu.com.br/docs/onboarding/embutida-eventos) atualizam a interface. `ready` indica que a página carregou. Em `step`, respeite `viewport` quando a captura pedir tela cheia. `sessionRequired` solicita nova confirmação do código. `externalLink` abre ajuda ou termos e `error` indica um erro que a própria página já exibiu.

`proposalId` é opcional. Na verificação facial, `closed(.completed)` e `closed(.canceled)` podem chegar sem ele. O primeiro indica que a captura terminou. A aprovação deve ser confirmada pelo servidor. Valores novos ficam disponíveis em `rawValue`.

## Proteção da sessão

- O SDK verifica se o link é de app e usa HTTPS, exceto em desenvolvimento local. Ele aceita links em qualquer domínio, inclusive no da sua empresa, sem configuração no app. O servidor da jornada valida a assinatura.
- A WebView só aceita mensagens do quadro principal, da origem da jornada, com o identificador aleatório da instância. A sessão fica em memória por padrão.
- Use `AccountOpeningOptions` para ajustar microfone, armazenamento e links externos. Em geral, deixe `returnURL` sem valor para respeitar o retorno assinado no link. Ative `isInspectable` apenas em desenvolvimento.

## Problemas comuns

| Sinal | O que verificar |
| --- | --- |
| `invalidEmbedURL` | Use a `embedUrl` ou a `capture_url` emitida para `app`. Preserve o caminho e os parâmetros recebidos, inclusive a assinatura. |
| `httpStatus(403)` | Confira se o link foi substituído. Consulte a proposta antes de [gerar outro link](https://docs.payzu.com.br/docs/onboarding/embutida-gerar-outro-link). |
| `onReturn` não foi chamado | Confira se o servidor enviou `embed.returnUrl` na proposta e se o cliente tocou em **Voltar ao app**. |

Para conferir a versão em execução, leia `PayZuOnboardingVersion.current`.
