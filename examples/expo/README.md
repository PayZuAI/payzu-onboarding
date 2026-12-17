# Exemplo: app Expo

Um app mínimo que abre a jornada com `@payzu/onboarding-react-native`. Não faz parte do workspace: instale à parte.

```sh
cd sdks/examples/expo
npm install
npx expo start            # Expo Go: escaneie o QR
npx expo run:ios          # build de desenvolvimento (aplica o plugin de permissões)
```

Para testar a versão local do pacote em vez da publicada: `cd ../../packages/react-native && yarn pack --out pacote.tgz`, depois `npm install ../../packages/react-native/pacote.tgz` aqui.

No app, cole o `embedUrl` de uma proposta embutida para app (`criar --app` no exemplo de backend) e toque em "Abrir conta". Modo avião antes de tocar mostra a tela de erro com "Tentar de novo".
