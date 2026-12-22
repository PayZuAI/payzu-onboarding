# Exemplo: página hospedeira (web)

Uma página estática que desenha a abertura de conta e a verificação facial com `@payzu/onboarding-web` e lista os eventos que elas mandam.

```sh
cd sdks && yarn install && yarn build
yarn workspace @payzu/example-onboarding-web start   # http://localhost:4300
```

1. Crie a proposta embutida para esta página: `criar --embed` no exemplo de backend cadastra `http://localhost:4300` em `allowedOrigins` e imprime o `embedUrl`.
2. Cole o `embedUrl` no campo e clique em "Abrir a jornada".

Para a facial, use `facial --embed` no exemplo de backend, cole a `capture_url` e clique em "Abrir a verificação facial".

O contêiner tem altura fixa (`#frame { height: 760px }`) e vira tela cheia quando a jornada pede (`viewport: 'full'`).
