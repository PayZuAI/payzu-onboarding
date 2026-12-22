# Exemplo: backend (Node)

Um CLI que faz o que o seu backend faria com `@payzu/onboarding`: cria a proposta por link ou embutida (cadastrando antes a origem da página), acompanha, emite outro link, inicia a autenticação facial, pede o domínio próprio e recebe callbacks assinados.

Requer Node 24: o CLI roda `src/cli.ts` direto, sem compilar.

```sh
cd sdks && yarn install && yarn build
cp examples/backend/.env.example examples/backend/.env   # preencha
set -a; source examples/backend/.env; set +a
yarn workspace @payzu/example-onboarding-backend start <comando>
```

| Comando | O que faz |
| --- | --- |
| `criar [cnpj] [--embed \| --app]` | Cria uma proposta de empresa e imprime `id`, `delivery` e o link. Sem opção, por link (`journeyUrl`); com `--embed`, garante `ALLOWED_ORIGIN` em `allowedOrigins` (`settings.updateEmbed`) e embute na página (`embed.origin`); com `--app`, embute no app (`embed.host = 'app'`). Os dois imprimem o `embedUrl`. Sem CNPJ usa o de teste do sandbox. |
| `status <id>` | Imprime a proposta. |
| `link <id> [--embed \| --app]` | Emite outro link (o anterior deixa de abrir). Numa proposta embutida, a opção troca o destino (do site para o app, por exemplo). |
| `facial [cpf] [--embed \| --app]` | Inicia uma autenticação facial e imprime `id` e `capture_url`. Sem opção, para abrir no navegador; com `--embed`, na página do exemplo web; com `--app`, no app Expo. |
| `facial-status <id>` | Imprime a autenticação facial, sem o CPF. |
| `dominio [host]` | Mostra o domínio dos links. Com `host`, pede a troca e imprime o CNAME a criar. |
| `callbacks` | Sobe um servidor em `CALLBACK_PORT` que verifica a assinatura e imprime apenas o evento, o ID da entrega e a tentativa. |

O cadastro da origem lê a seção e a grava inteira de volta (`settings.updateEmbed` substitui a seção): dois `criar --embed` ao mesmo tempo podem perder uma das origens. No seu backend, cadastre as origens uma vez, na configuração, e não a cada proposta.

Fluxo no sandbox: `criar` → abra o `journeyUrl` no navegador; ou `criar --embed` → cole o `embedUrl` no exemplo web (ou `criar --app` → no app Expo) → percorra a jornada (código `000000`) → `status <id>` até a decisão (ou `callbacks` para receber `proposal.decided`).

Facial: `facial` → abra a `capture_url` no navegador (ou use `--embed` e `--app` como na proposta) → faça a captura → `facial-status <id>` (ou `callbacks` para receber `face_authentication.updated`). A autenticação facial precisa estar habilitada para o seu tenant.
