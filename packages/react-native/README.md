# @payzu/onboarding-react-native

Abra o cadastro da PayZu no seu app iOS ou Android com `AccountOpeningView` e a verificação facial com `FaceVerificationView`. A tela informa o andamento. O seu servidor cria a proposta ou a autenticação facial, entrega o link ao app e confirma o resultado.

## Requisitos

|                        | Mínimo                                                                  |
| ---------------------- | ----------------------------------------------------------------------- |
| React                  | 18                                                                      |
| React Native           | 0.76                                                                    |
| `react-native-webview` | 13.12                                                                   |
| CSPRNG global          | `crypto.getRandomValues` (ex.: `react-native-get-random-values`)        |
| iOS                    | 15 (câmera dentro da `WKWebView`; permissão de mídia por página)        |
| Android                | API 24 (WebView atualizável pela Play; câmera concedida pela `WebView`) |
| Expo                   | SDK 52 (Expo Go incluído; plugin de config no `prebuild`)               |

## Instalação

Em um projeto React Native CLI, instale o pacote, a WebView e o polyfill de `crypto.getRandomValues`. No iOS, atualize os pods.

```sh
npm install @payzu/onboarding-react-native react-native-webview react-native-get-random-values
cd ios && pod install
```

Com React Native anterior ao 0.81, use `react-native-get-random-values@1.11.0`.

No Expo, instale a WebView e o polyfill de `crypto.getRandomValues` compatíveis com o seu projeto. Para usar o navegador do sistema, instale também `expo-web-browser`.

```sh
npm install @payzu/onboarding-react-native
npx expo install react-native-webview react-native-get-random-values
# Apenas para openAccountOpening
npx expo install expo-web-browser
```

Importe o polyfill uma vez na entrada do app, antes de montar `AccountOpeningView` ou `FaceVerificationView`:

```ts
import 'react-native-get-random-values';
```

O pacote interpreta os endereços da jornada e de retorno no iOS e Android sem alterar a implementação global de `URL` do app. Se `crypto.getRandomValues` não estiver disponível no ambiente, a view não abre a WebView e reporta `{ kind: 'unsupported', description }` em `onLoadError`.

## Permissões

A captura usa a câmera e, no iOS, os sensores de movimento. Microfone não é exigido.

**iOS (`Info.plist`)**

```xml
<key>NSCameraUsageDescription</key>
<string>Usamos a câmera para fotografar seu documento e sua selfie na abertura de conta.</string>
<key>NSMotionUsageDescription</key>
<string>Usamos os sensores de movimento para orientar a captura do documento.</string>
```

Sem `NSCameraUsageDescription` o iOS encerra o app na hora em que a página pede a câmera.

**Android (`AndroidManifest.xml`)**

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-feature android:name="android.hardware.camera" android:required="false" />
```

A `WebView` concede a câmera à página quando o app já tem a permissão; se ainda não tiver, ela mesma pede em tempo de execução. Para evitar o pedido no meio da jornada, peça antes de abrir (`PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)`).

**Expo (`app.json`)**

```json
{
  "expo": {
    "plugins": [
      [
        "@payzu/onboarding-react-native",
        { "cameraPermissionText": "Usamos a câmera para fotografar seu documento e sua selfie." }
      ]
    ]
  }
}
```

O plugin escreve as duas chaves do `Info.plist` (`cameraPermissionText`, `motionPermissionText`; `microphonePermissionText` só se você quiser conceder microfone) e `android.permission.CAMERA` em `expo prebuild`. No Expo Go nada roda: o app Go já tem as permissões.

## Prepare o retorno no servidor

Use `embed: { host: 'app' }` para abrir a jornada na WebView sem botão de retorno. Para oferecer “Voltar ao app”, cadastre a URL uma vez por ambiente e informe `returnUrl` na criação. O servidor precisa dos escopos `settings:read` e `settings:write` para atualizar o cadastro. Preserve as duas listas.

```ts
const returnUrl = 'https://app.suaempresa.com.br/conta/volta';
const { allowedOrigins, returnUrls } = await api.settings.embed();
await api.settings.updateEmbed({
  allowedOrigins,
  returnUrls: [...new Set([...returnUrls, returnUrl])],
});
```

Ao [criar a proposta](https://docs.payzu.com.br/docs/onboarding/embutida-criar-proposta), envie `embed: { host: 'app', returnUrl }` com os dados do cliente. Se você usava a versão 0.1.0 do SDK de servidor, retire `journey` e `variables`.

A WebView intercepta a volta e chama `onReturn`. Você também pode usar um esquema próprio, como `suaempresa://abertura`, dentro da WebView. Para o navegador do sistema, configure um Universal Link no iOS ou App Link no Android.

## Uso

O app recebe a `embedUrl` por uma chamada autenticada ao seu servidor. Mantenha o link fora dos registros, da análise de uso e de gravações de tela. Ao repetir a criação, o campo pode vir nulo. Recupere no servidor o link guardado ou [emita outro](https://docs.payzu.com.br/docs/onboarding/embutida-gerar-outro-link) quando precisar invalidar o anterior.

Este componente recebe um link de app válido. A função `atualizar` pede ao seu servidor o estado da proposta da sessão quando o cliente volta. Confira também os [exemplos de integração no app](https://docs.payzu.com.br/docs/onboarding/embutida-no-app).

```tsx
import { AccountOpeningView } from '@payzu/onboarding-react-native';

export function Cadastro({ embedUrl, atualizar }: { embedUrl: string; atualizar: () => void }) {
  return <AccountOpeningView url={embedUrl} onReturn={atualizar} />;
}
```

Para buscar o link sob demanda, use `useAccountOpening({ fetchSession })`. Implemente `fetchSession` para retornar `{ url: embedUrl }`. Chame `present()` ao tocar em “Abrir conta” e passe `viewProps` para `AccountOpeningView` quando o estado for `open`. O hook marca `returned` na volta. Consulte a proposta no servidor antes de exibir a decisão.

Dê a tela inteira à view (`flex: 1` dentro de uma tela sem cabeçalho ou com `SafeAreaView`): a captura abre em tela cheia dentro da página.

### Carregando, erro e "Tentar de novo"

Enquanto a página carrega, a view mostra "Carregando…". Se a página não carregar (sem rede, serviço fora, resposta HTTP de erro, processo da página morto, 30 s sem resposta), mostra "Não foi possível carregar a abertura de conta." com "Tentar de novo", que carrega a página de novo. Nada disso muda a proposta.

```tsx
<AccountOpeningView
  url={embedUrl}
  onLoadError={(error) => log('abertura não carregou', error.kind)} // 'network' | 'http' | 'crash' | 'timeout' | 'unsupported'
  renderLoading={() => <MeuSpinner />} // opcional
  renderError={(error, retry) => <MeuErro onRetry={retry} />} // opcional
  loadTimeoutMs={30_000} // 0 espera para sempre
  messages={{ loading: 'Um instante…', retry: 'De novo' }} // textos das telas padrão
/>
```

`ref.current.reload()` faz o mesmo que o botão. Uma `url` nova na mesma view recomeça o carregamento.

### No navegador do sistema

```ts
import { openAccountOpening } from '@payzu/onboarding-react-native/expo';

const result = await openAccountOpening({ url: embedUrl, returnUrl: 'https://app.suaempresa.com.br/conta/volta' });
```

Use o endereço HTTPS exato de `embed.returnUrl` da proposta. Se ele estiver ausente no link, usar outro protocolo ou divergir do endereço informado, o SDK rejeita a chamada antes de abrir o navegador. Se o usuário fechar a janela ou o destino de volta for diferente, o resultado será `dismissed`. Em `returned`, use `hint` apenas para orientar a tela. Confirme o resultado no servidor.

No iOS, a volta por Universal Link exige iOS 17.4 ou superior e uma versão de `expo-web-browser` com suporte a `preferUniversalLinks`. Use a WebView quando o dispositivo ou a versão do Expo não oferecer esse recurso.

## Verificação facial

Para conferir a identidade de quem já é seu cliente, [inicie a autenticação facial no servidor](../node/README.md#autenticação-facial) com `embed: { host: 'app' }` e entregue a `capture_url` ao app. O hook busca o link quando a pessoa toca no botão.

```tsx
import { Button } from 'react-native';
import { FaceVerificationView, useFaceVerification } from '@payzu/onboarding-react-native';

export function ConfirmarIdentidade({ iniciar }: { iniciar: () => Promise<{ url: string; verificationId?: string }> }) {
  const face = useFaceVerification({ fetchSession: iniciar });
  if (face.status === 'open' && face.viewProps) return <FaceVerificationView {...face.viewProps} />;
  return <Button title="Confirmar identidade" onPress={() => void face.present()} />;
}
```

`iniciar` chama o seu servidor e devolve `{ url: capture_url, verificationId: id }`. Se você já tem o link, use a view direto: `<FaceVerificationView url={captureUrl} onEvent={handle} onReturn={fechar} />`. As telas de carregando e erro são as mesmas da abertura de conta.

| `status`   | Quando                                                                                                           | O que fazer                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `idle`     | Antes de `present()` ou depois de `dismiss()`/`reset()`.                                                         | Mostrar o botão.                                   |
| `loading`  | `fetchSession` em curso.                                                                                         | Esperar.                                           |
| `open`     | Há link; a view está na tela.                                                                                    | Renderizar `viewProps`.                            |
| `closed`   | `reason: 'completed'`: a captura terminou. `'expired'`: o prazo passou. `'canceled'`: a tentativa foi encerrada. | Consultar o resultado no servidor.                 |
| `returned` | A pessoa tocou em "Voltar ao app".                                                                               | Fechar a view e consultar o resultado no servidor. |
| `error`    | `fetchSession` lançou (`face.error`).                                                                            | Mostrar o erro do app e oferecer `retry()`.        |

`completed` indica o fim da captura, não a aprovação. O resultado chega no callback `face_authentication.updated` ou em `faceAuthentications.get(id)`, no servidor.

- **Sair da tela encerra a tentativa.** Quando o app vai para segundo plano ou a view sai da tela, a captura é cancelada e o estado vira `closed` com `canceled`. Depois de um evento `error`, o estado é o mesmo, mas a tentativa pode seguir aberta: o servidor a consulta antes de iniciar outra. Para tentar de novo, o servidor precisa de um `external_id` novo.
- **No Android, peça a câmera antes de abrir** (`PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)`). Sem a permissão, a ida para segundo plano não encerra a tentativa, porque o próprio pedido de permissão pausa o app.
- **A sessão não fica guardada.** A view usa a `WebView` em modo anônimo. No Android, isso também limpa os cookies e o cache das outras `WebView`s do app.

## Eventos

| `type`             | Campos                                              | Significado                                                                                                                                                       |
| ------------------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ready`            |                                                     | A jornada carregou.                                                                                                                                               |
| `step`             | `step`, `stepType`, `position`, `total`, `viewport` | Etapa atual; `viewport: 'full'` na captura, na página do banco e enquanto a câmera do documento está aberta. Pode repetir a mesma etapa com `viewport` diferente. |
| `session-required` |                                                     | A pessoa vai confirmar o código de novo (acontece sempre depois de um link novo).                                                                                 |
| `submitted`        |                                                     | Proposta enviada.                                                                                                                                                 |
| `decided`          | `status`                                            | Decidida na hora (`APPROVED` ou `REPROVED`).                                                                                                                      |
| `closed`           | `reason`                                            | `expired` ou `unavailable` (abaixo).                                                                                                                              |
| `external-link`    | `url`                                               | A pessoa abriu ajuda ou termos; a view abre no navegador do sistema.                                                                                              |
| `error`            | `code`                                              | A página já mostrou o erro e, quando cabe, "Tentar de novo"; não mostre `code`.                                                                                   |

O campo `proposalId` pode vir como `null`. Guarde no servidor o ID da proposta associada à sessão do cliente. Para confirmar a decisão, use o [callback](https://docs.payzu.com.br/docs/onboarding/callbacks) ou [consulte a proposta](https://docs.payzu.com.br/docs/onboarding/consultar-proposta) com `api.proposals.get({ id })` no SDK Node.js. Essa chamada usa `GET /v1/proposals/lookup`.

## Estados

`useAccountOpening` expõe `status`:

| `status`                | Quando                                                                                                                                                 | O que fazer                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `idle`                  | Antes de `present()` ou depois de `dismiss()`/`reset()`.                                                                                               | Mostrar o botão de abrir.                                                                                                       |
| `loading`               | `fetchSession` em curso.                                                                                                                               | Esperar.                                                                                                                        |
| `open`                  | Há sessão; a view está na tela.                                                                                                                        | Renderizar `viewProps`.                                                                                                         |
| `submitted` / `decided` | Veio o evento.                                                                                                                                         | Mostrar a confirmação do app; o resultado chega por callback.                                                                   |
| `closed`                | `reason: 'expired'`: a proposta venceu; `issueLink` responde `410 proposal_expired`. `reason: 'unavailable'`: o link foi trocado ou a proposta fechou. | Backend cria proposta nova (`clientCode` novo) ou, se a proposta ainda estiver aberta, emite outro link; o app chama `retry()`. |
| `returned`              | A página navegou para o `returnUrl` ("Voltar ao app").                                                                                                 | Fechar a view; reler a proposta no backend.                                                                                     |
| `error`                 | `fetchSession` lançou (`opening.error`).                                                                                                               | Mostrar o erro do app e oferecer `retry()`.                                                                                     |

Um link novo pede o código de confirmação de novo (`session-required`) e retoma a etapa em que a pessoa parou. A `embedUrl` vale até ser trocada por `issueLink` ou até a proposta vencer.

## Erros

| Onde                                 | Como aparece                                                                                                                                                                                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A página não carregou                | `onLoadError` com `kind` (`network` com `code`/`description` do sistema, `http` com `status`, `crash`, `timeout`, `unsupported` quando `crypto.getRandomValues` falta no ambiente); a view mostra o erro e o botão. No hook, `opening.loadError`; o `status` segue `open`. |
| `fetchSession` falhou                | `status: 'error'`, causa em `opening.error`.                                                                                                                                                                                                                               |
| O link não é de app                  | `AccountOpeningView` e `FaceVerificationView` lançam na montagem: peça o link com `embed.host = 'app'`.                                                                                                                                                                    |
| A API recusou algo dentro da jornada | Evento `error { code }`; a página já tratou.                                                                                                                                                                                                                               |

## Expo e Expo Go

`react-native-webview` faz parte do Expo Go, então o SDK roda lá sem build nativo. Em build de desenvolvimento ou de loja, o plugin de config escreve as permissões.

| Expo SDK | `react-native-webview` no Go | React Native |
| -------- | ---------------------------- | ------------ |
| 52       | 13.12.5                      | 0.76         |
| 53       | 13.13.5                      | 0.79         |
| 54       | 13.15.0                      | 0.81         |
| 58       | 14.0.1                       | 0.88         |

Instale a versão que o Expo fixa (`npx expo install react-native-webview`).

## Problemas comuns

- **Tela branca:** a view precisa de altura. Ponha-a numa tela inteira (`flex: 1`); dentro de um `ScrollView` ela fica com altura zero.
- **"Este link não é de app":** o link foi pedido com `embed.origin` (página). Para o app, `embed: { host: 'app' }`.
- **Erro `http` 403:** a assinatura do link não é deste destino (link trocado por `issueLink`, ou `embed.returnUrl` diferente do cadastrado). Peça um link novo ao backend.
- **A câmera não abre no Android:** falta `android.permission.CAMERA` no manifesto do app (o plugin do Expo escreve; no React Native CLI é à mão).
- **O app fecha ao abrir a câmera no iOS:** falta `NSCameraUsageDescription` no `Info.plist`.
- **`closed { reason: 'expired' }` e `issueLink` responde 410:** a proposta venceu; crie outra com `clientCode` novo.
- **Metro antigo não resolve `@payzu/onboarding-react-native/expo`:** até o React Native 0.78 o Metro ignora `exports`; os arquivos `expo.js`/`expo.d.ts` na raiz do pacote cobrem isso, nada a configurar.
- **Links externos:** ajuda e termos abrem no navegador do sistema (`Linking.openURL`); a `WebView` nunca sai da jornada.

## Como a WebView é protegida

- O link abre em qualquer domínio, inclusive no [seu](../node/README.md#domínio-próprio). Não há lista de endereços para configurar no app.
- Só a jornada navega no quadro principal; o que sai dela abre no navegador do sistema (`Linking`), e a volta ao app (`returnUrl`) é interceptada e vira `onReturn`.
- Os quadros internos da página (captura, página do banco) não são barrados.
- Cada `WebView` recebe um nonce injetado no quadro principal; só mensagens com ele chegam ao app.
- Mídia inline, sem gesto para reproduzir, câmera concedida ao host da página, armazenamento da sessão ligado, sem múltiplas janelas, sem acesso a arquivo, sem cookies compartilhados.

`webViewPropsOf`, `navigationPolicyOf` e `parseBridgeMessage` são exportados para quem monta a `WebView` por conta própria.

## Versões suportadas

Os pacotes Web, React Native e Node.js podem receber atualizações separadamente. Confira a [instalação de cada SDK](https://docs.payzu.com.br/sdks/onboarding).
