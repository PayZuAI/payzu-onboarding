# Exemplo: página hospedeira (web)

Uma página estática que desenha a jornada de abertura de conta com `@payzu/onboarding-web` e lista os eventos que ela manda.

```sh
cd sdks && yarn install && yarn build
yarn workspace @payzu/example-onboarding-web start   # http://localhost:4300
```

1. Crie a proposta embutida para esta página: `criar --embed` no exemplo de backend cadastra `http://localhost:4300` em `allowedOrigins` e imprime o `embedUrl`.
2. Cole o `embedUrl` no campo e clique em "Abrir a jornada".

O contêiner tem altura fixa (`#frame { height: 760px }`) e vira tela cheia quando a jornada pede (`viewport: 'full'`).
