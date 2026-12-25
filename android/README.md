# PayZu Onboarding para Android

Para abrir o cadastro ou a verificação facial em Jetpack Compose, use `br.com.payzu:onboarding-compose`. O componente já solicita a câmera e abre o seletor de arquivos. Em uma tela com Views, use `br.com.payzu:onboarding` e conecte essas ações à sua Activity.

## Instalação

O SDK exige Android 7.0 ou superior (API 24). Os exemplos usam `compileSdk = 36`, Java 17, Kotlin 2.4.20 e Android Gradle Plugin 9.4.0. O exemplo Compose usa o BOM `2026.03.00`.

Em `settings.gradle.kts`, mantenha os repositórios do seu projeto e limite o repositório da PayZu aos dois módulos de Onboarding.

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

No `build.gradle.kts` do módulo com Compose, inclua o artefato abaixo. Ele já traz o módulo principal.

```kotlin
dependencies {
  implementation("br.com.payzu:onboarding-compose:0.4.0")
}
```

Se sua tela usa Views, instale apenas o módulo principal.

```kotlin
dependencies {
  implementation("br.com.payzu:onboarding:0.4.0")
}
```

## Prepare o cadastro no servidor

1. Para exibir **Voltar ao app**, [cadastre o endereço de retorno](https://docs.payzu.com.br/docs/onboarding/embutida-paginas-e-apps) em `returnUrls` no ambiente da proposta. A atualização substitui a lista inteira. Preserve as entradas existentes.
2. [Crie a proposta](https://docs.payzu.com.br/docs/onboarding/embutida-criar-proposta) com `embed.host` igual a `app`. Para receber `onReturn` nos exemplos abaixo, envie também `embed.returnUrl` com a URL cadastrada, como `exemplo://abertura-de-conta`. A WebView intercepta esse endereço. Sem `returnUrl`, o cadastro abre sem o botão de retorno.
3. Entregue a `embedUrl` pela sessão autenticada do cliente. Mantenha a credencial da PayZu no servidor. Não grave o link em logs, relatórios de uso ou gravações de tela.

Implemente `fecharEConsultar` para fechar a tela e pedir ao servidor que [consulte a proposta da sessão](https://docs.payzu.com.br/docs/onboarding/consultar-proposta). A URL de retorno pode trazer `proposalId` e `status`, mas a decisão deve vir do servidor.

## Mostre o cadastro com Compose

```kotlin
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import br.com.payzu.onboarding.compose.AccountOpening
import br.com.payzu.onboarding.session.AccountOpeningSession

@Composable
fun Cadastro(embedUrl: String, fecharEConsultar: () -> Unit) {
  AccountOpening(
    session = AccountOpeningSession(embedUrl),
    onEvent = {},
    onReturn = { fecharEConsultar() },
    modifier = Modifier.fillMaxSize(),
  )
}
```

Reserve a tela inteira para a captura. Se o servidor emitir outro link, atualize `embedUrl`. A mudança de sessão carrega a página nova. Para personalizar as telas de carregamento e falha, use os parâmetros `loading` e `failure`.

## Mostre o cadastro com Views

O manifesto da biblioteca declara `INTERNET` e `CAMERA`. Fora do Compose, forneça `CameraPermissionRequester` para pedir a câmera à Activity e `FileChooserLauncher` para selecionar o documento.

```kotlin
import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.session.AccountOpeningSession
import br.com.payzu.onboarding.view.AccountOpeningListener
import br.com.payzu.onboarding.view.AccountOpeningView
import br.com.payzu.onboarding.web.AccountOpeningOptions
import br.com.payzu.onboarding.web.CameraPermissionRequester
import br.com.payzu.onboarding.web.FileChooserLauncher

fun mostrarCadastro(
  view: AccountOpeningView,
  embedUrl: String,
  camera: CameraPermissionRequester,
  arquivos: FileChooserLauncher,
  fecharEConsultar: () -> Unit,
) {
  view.listener = object : AccountOpeningListener {
    override fun onEvent(event: AccountOpeningEvent) = Unit
    override fun onReturn(hint: ReturnHint) = fecharEConsultar()
  }
  view.load(
    AccountOpeningSession(embedUrl),
    AccountOpeningOptions(cameraPermissionRequester = camera, fileChooserLauncher = arquivos),
  )
}
```

Conecte a solicitação de câmera a `ActivityResultContracts.RequestPermission`. Para arquivos, abra `params.createIntent()` e entregue a resposta de `FileChooserParams.parseResult`. Ao sair, chame `view.destroy()` para liberar a WebView.

## Verificação facial

Para conferir a identidade de quem já é seu cliente, o servidor inicia uma autenticação facial com `embed.host` igual a `app` e entrega a `capture_url` ao app. Não é preciso criar proposta.

```kotlin
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import br.com.payzu.onboarding.compose.FaceVerification
import br.com.payzu.onboarding.face.FaceVerificationEvent
import br.com.payzu.onboarding.face.FaceVerificationSession

@Composable
fun ConfirmarIdentidade(captureUrl: String, fecharEConsultar: () -> Unit) {
  FaceVerification(
    session = FaceVerificationSession(captureUrl),
    onEvent = { event -> if (event.kind is FaceVerificationEvent.Kind.Closed) fecharEConsultar() },
    onReturn = { fecharEConsultar() },
    modifier = Modifier.fillMaxSize(),
  )
}
```

`Closed(COMPLETED)` indica que a captura terminou, não a aprovação. Confirme o resultado no servidor pelo callback `face_authentication.updated` ou pela consulta da tentativa.

Quando o app vai para segundo plano ou a tela é destruída, o SDK encerra a tentativa, menos depois de um evento `Error`: ela pode seguir aberta, e o servidor a consulta antes de iniciar outra. Para tentar de novo, o servidor inicia outra com um `external_id` novo. Girar a tela não encerra a tentativa: guarde a `capture_url` num `ViewModel` e a verificação reabre na mesma. Se o app também busca o link, use `rememberFaceVerificationController`.

Em uma tela com Views, use `FaceVerificationView` com `FaceVerificationListener` e `FaceVerificationOptions(cameraPermissionRequester = camera)`. A view acompanha a Activity e encerra a tentativa em `onStop`. Ao sair, chame `view.destroy()`.

## Eventos e resultado

Use [os eventos da página](https://docs.payzu.com.br/docs/onboarding/embutida-eventos) para atualizar a interface. `proposalId` é opcional.

| Evento | Como tratar |
| --- | --- |
| `Ready`, `Step` | A página carregou ou mudou de etapa. Respeite o pedido de tela cheia durante a captura. |
| `SessionRequired` | A página pede outra confirmação do código. |
| `Submitted`, `Decided` | Informe o envio e confirme o resultado no servidor. |
| `Closed(EXPIRED)` | A proposta venceu. O servidor precisa criar outra com novo `clientCode`. |
| `Closed(UNAVAILABLE)` | Consulte a proposta antes de [gerar outro link](https://docs.payzu.com.br/docs/onboarding/embutida-gerar-outro-link). |
| `Closed(COMPLETED)`, `Closed(CANCELED)` | A verificação facial terminou ou foi cancelada. Esses eventos podem chegar sem `proposalId`. Confirme o resultado no servidor. |
| `ExternalLink`, `Error` | O SDK abre o link de ajuda ou a própria página apresenta o erro. |

Se o app também gerencia a busca da sessão, use `AccountOpeningController`. Chame `present()`, observe `state` e `session` e encaminhe `onEvent` e `onReturn` para `handle` e `handleReturn`. Depois de `dismiss()` ou de outra abertura, o controlador descarta respostas atrasadas.

## Falhas de carregamento

| `PageFailure` | O que verificar |
| --- | --- |
| `InvalidEmbedUrl` | Use a `embedUrl` ou a `capture_url` emitida para `app`. Preserve o caminho e os parâmetros recebidos, inclusive a assinatura. |
| `Http(403)` | O link pode ter sido substituído. Consulte a proposta no servidor. |
| `Network` ou `Http` | Verifique a rede ou o serviço e tente carregar a página novamente com `retry()`. |
| `Ssl` | Confira o certificado do servidor. O SDK interrompe a navegação. |
| `RendererGone` ou `WebViewUnavailable` | Tente recarregar ou atualize a WebView do aparelho. |

## Proteção da sessão

O SDK aceita links em qualquer domínio, inclusive no da sua empresa, sem configuração no app. A WebView restringe a navegação principal à origem do link e abre links externos fora da tela. O SDK valida a origem e o identificador aleatório das mensagens com `WebMessageListener`. Em versões antigas da WebView, a ponte Java verifica o identificador. Ative `isInspectable` somente em desenvolvimento.

## Testes no projeto do SDK

O app `sample` abre a `embedUrl` que você colar. Os testes de dispositivo usam uma página local em `127.0.0.1` e uma WebView real.

```sh
./gradlew :onboarding:testDebugUnitTest :onboarding:lintRelease :onboarding-compose:lintRelease :sample:assembleDebug
./gradlew :onboarding:connectedDebugAndroidTest
```

Confira a versão em `PayZuOnboardingVersion.CURRENT`.
