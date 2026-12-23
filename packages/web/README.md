# @payzu/onboarding-web

Abra o cadastro e a verificação facial da PayZu na sua página com um `iframe`. Você pode usar JavaScript ou os componentes para React 18 ou superior. O servidor cria a proposta ou a autenticação facial e entrega à página apenas o link.

## Requisitos

- Navegadores em suporte: Chrome, Edge, Firefox e Safari (últimas duas versões); Safari do iOS 15 ou mais recente (câmera dentro de `iframe` exige `allow="camera"`, que o SDK põe).
- Página servida por `https` (a câmera só abre em contexto seguro; `http://localhost` vale em desenvolvimento).
- A origem exata da sua página (`https://host[:porta]`) cadastrada em `allowedOrigins` da organização.

## Instalação

```sh
npm install @payzu/onboarding-web
```

## Prepare a página no servidor

Cadastre a origem da página uma vez por ambiente. Use apenas protocolo, domínio e porta, por exemplo `https://app.suaempresa.com.br`. O servidor precisa dos escopos `settings:read` e `settings:write`. A atualização substitui as duas listas, então preserve as origens e os retornos dos apps que já estão cadastrados.

```ts
const origin = 'https://app.suaempresa.com.br';
const { allowedOrigins, returnUrls } = await api.settings.embed();
await api.settings.updateEmbed({
  allowedOrigins: [...new Set([...allowedOrigins, origin])],
  returnUrls,
});
```

Na criação da proposta, envie `embed: { origin }`. Se você usava a versão 0.1.0 do SDK de servidor, retire `journey` e `variables`. Confira [como criar a proposta](https://docs.payzu.com.br/docs/onboarding/embutida-criar-proposta).

## Uso

Receba `embedUrl` do seu servidor por uma chamada autenticada. Se o campo vier nulo ao repetir a criação, recupere o link que o servidor guardou. [Emita outro link](https://docs.payzu.com.br/docs/onboarding/embutida-gerar-outro-link) só quando precisar substituir o anterior. Mantenha o link fora da barra de endereços, dos registros e das ferramentas de análise.

No clique do cliente, peça acesso aos sensores do iOS antes de abrir a jornada. O exemplo recebe uma função que pede ao seu servidor o estado atualizado da proposta.

```ts
import { mount, requestMotionPermission } from '@payzu/onboarding-web';

export async function abrirCadastro(container: HTMLElement, embedUrl: string, atualizar: () => void) {
  await requestMotionPermission();
  container.style.height = '100dvh';
  const frame = mount({
    container,
    url: embedUrl,
    onEvent(event) {
      if (event.type === 'submitted' || event.type === 'decided' || event.type === 'closed') atualizar();
    },
  });
  return frame.unmount;
}
```

Guarde a função retornada por `await abrirCadastro(...)` e chame-a ao fechar a tela ou antes de montar outro link. Veja a [integração na página](https://docs.payzu.com.br/docs/onboarding/embutida-na-pagina).

## Com React

Troque `url` para carregar outro link. Alterar apenas o título mantém a sessão aberta.

```tsx
import { AccountOpeningFrame } from '@payzu/onboarding-web/react';

<AccountOpeningFrame url={embedUrl} onEvent={handle} style={{ height: '100dvh' }} />;
```

**O contêiner precisa de altura.** O `iframe` ocupa 100% do contêiner; um contêiner sem altura própria mostra nada (ou os 150 px padrão do navegador). Use tela cheia no celular (`height: 100dvh`) e um cartão de altura fixa no desktop (`height: 720px`). Fora de produção o `mount` avisa no console quando a altura é 0 (`quiet: true` desliga).

## Verificação facial

Para conferir a identidade de quem já é seu cliente, [inicie a autenticação facial no servidor](../node/README.md#autenticação-facial) com `embed: { origin }` e entregue a `capture_url` à página.

```ts
import { mountFaceVerification, requestMotionPermission } from '@payzu/onboarding-web';

export async function abrirFacial(container: HTMLElement, captureUrl: string, consultar: () => void) {
  await requestMotionPermission();
  container.style.height = '100dvh';
  const frame = mountFaceVerification({
    container,
    url: captureUrl,
    onEvent(event) {
      if (event.type !== 'closed') return;
      frame.unmount();
      consultar();
    },
  });
  return frame.unmount;
}
```

No React, use `FaceVerificationFrame`.

```tsx
import { FaceVerificationFrame } from '@payzu/onboarding-web/react';

<FaceVerificationFrame url={captureUrl} onEvent={handle} style={{ height: '100dvh' }} />;
```

| `type`          | Campos   | Significado                                                                                                                                          |
| --------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ready`         |          | A página carregou.                                                                                                                                   |
| `closed`        | `reason` | `completed`: a captura terminou. `expired`: o prazo passou. `canceled`: a tentativa foi encerrada.                                                   |
| `external-link` | `url`    | A pessoa abriu ajuda ou termos numa aba nova.                                                                                                        |
| `error`         | `code`   | Erro que a página já mostrou, com "Tentar de novo" quando cabe; não mostre `code`. Com `page_load_timeout`, a página não abriu: mostre você a falha. |

`completed` indica o fim da captura, não a aprovação. Confirme o resultado no servidor pelo callback `face_authentication.updated` ou por `faceAuthentications.get(id)`. Os eventos trazem `verificationId` quando você o informa em `mountFaceVerification` ou no componente.

Retirar o `iframe` não encerra a tentativa. Ela segue aberta até `expires_at`. Para abrir de novo, repita a criação com o mesmo `external_id` e use a `capture_url` nova.

## Eventos

| `type`             | Campos                                              | Significado                                                                                                                                                                                                                                                               |
| ------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ready`            |                                                     | A jornada carregou.                                                                                                                                                                                                                                                       |
| `step`             | `step`, `stepType`, `position`, `total`, `viewport` | Etapa atual; `viewport: 'full'` pede tela cheia (captura, página do banco, câmera do documento aberta). Pode repetir a mesma etapa com `viewport` diferente.                                                                                                              |
| `session-required` |                                                     | A pessoa vai confirmar o código de novo (acontece sempre depois de um link novo).                                                                                                                                                                                         |
| `submitted`        |                                                     | Proposta enviada.                                                                                                                                                                                                                                                         |
| `decided`          | `status`                                            | Decidida na hora (`APPROVED` ou `REPROVED`).                                                                                                                                                                                                                              |
| `closed`           | `reason`                                            | `expired`: a proposta venceu; `issueLink` responde `410 proposal_expired`, então o backend cria uma proposta nova (`clientCode` novo). `unavailable`: o link foi trocado ou a proposta fechou; releia a proposta no backend e, se ainda estiver aberta, emita outro link. |
| `external-link`    | `url`                                               | A pessoa abriu ajuda ou termos numa aba nova.                                                                                                                                                                                                                             |
| `error`            | `code`                                              | Erro que a página já mostrou, com "Tentar de novo" quando cabe (rede, serviço indisponível); não mostre `code`. Com `page_load_timeout`, a página não abriu: mostre você a falha.                                                                                         |

O campo `proposalId` pode vir como `null`. Guarde no servidor o ID da proposta associada à sessão do cliente. Para confirmar a decisão, use o [callback](https://docs.payzu.com.br/docs/onboarding/callbacks) ou [consulte a proposta](https://docs.payzu.com.br/docs/onboarding/consultar-proposta) com `api.proposals.get({ id })` no SDK Node.js. Essa chamada usa `GET /v1/proposals/lookup`.

## Erros

`mount` e `mountFaceVerification` lançam na hora quando a URL não serve a esta página, antes de desenhar qualquer coisa:

| Mensagem                                                                                      | Causa                                                            | Correção                                                            |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| "A URL informada não é um link embutido: use a embedUrl ou a capture_url devolvida pela API." | Não é o valor devolvido na criação ou por `issueLink`.           | Use `embedUrl` ou `capture_url`, nunca `journeyUrl`.                |
| "Este link foi emitido para um app (embed.host = "app"); numa página use embed.origin."       | Link pedido com `embed.host = 'app'` ou, na facial, sem `embed`. | Para a página, `embed: { origin }`.                                 |
| "Este link foi assinado para X, e esta página está em Y."                                     | A origem da página não é a assinada.                             | Peça o link com a origem exata desta página (cadastrada no tenant). |

O que a API recusa dentro da jornada chega como evento `error { code }`, já tratado na tela.

## Regras da página hospedeira

- Se a sua página envia `Permissions-Policy`, libere `camera`, `microphone`, `accelerometer`, `gyroscope` e `magnetometer` para a origem do link, por exemplo `camera=(self "https://verificacao.payzu.com.br")`. Com `camera=()` ou `camera=(self)` a câmera não abre dentro do `iframe`. O `iframe` já pede `allow="camera; microphone; geolocation; autoplay; encrypted-media; fullscreen; accelerometer; gyroscope; magnetometer"`.
- Se a sua página tem `Content-Security-Policy`, `frame-src` precisa incluir a origem do link (a de `embedUrl` ou `capture_url`). Com [domínio próprio](../node/README.md#domínio-próprio), é o seu domínio: libere-o antes de pedir a troca e mantenha o anterior enquanto houver link aberto.
- A URL é assinada para uma origem exata: `mount` recusa se a página não estiver nela.
- `embedUrl` e `capture_url` nunca em log, URL de página, analytics ou gravação de sessão.

## Problemas comuns

- **A jornada aparece cortada ou com 150 px:** o contêiner não tem altura. Veja "O contêiner precisa de altura".
- **403 "Esta página não pode ser aberta aqui" dentro do iframe:** a origem da página não está em `allowedOrigins` do tenant, ou o link foi trocado por `issueLink`.
- **O iframe fica em branco e o console mostra erro de CSP:** `frame-src` da sua página bloqueia a origem da jornada.
- **A câmera não abre e o console cita `Permissions policy violation`:** a `Permissions-Policy` da sua página não libera a origem do link. Veja "Regras da página hospedeira".
- **Chega `error` com `code: 'page_load_timeout'`:** a página do `iframe` não respondeu em 30 s (rede, serviço fora ou `frame-src`). Desmonte, avise a pessoa e ofereça tentar de novo com o mesmo link.
- **Os eventos não chegam:** o `mount` só aceita mensagens da origem da jornada e do próprio iframe; se você criou o `iframe` à mão, use `parseBridgeMessage` e confira `event.origin`/`event.source`.
- **Safari bloqueia armazenamento de terceiros:** a página tolera; a sessão do código fica em memória enquanto o iframe existir.
- **iOS não pede os sensores de movimento:** chame `requestMotionPermission()` num clique, antes de montar.

## Versões suportadas

Os pacotes Web, React Native e Node.js podem receber atualizações separadamente. Confira a [instalação de cada SDK](https://docs.payzu.com.br/sdks/onboarding).
