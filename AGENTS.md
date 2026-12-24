# PayZu Onboarding SDKs: guide for AI agents

PayZu is a Brazilian payments company. This repository has the ten SDKs that open accounts and check a person by the face. Each one also has a smaller repository of its own, with a guide for the code you write.

## To use an SDK

One SDK runs on the server, creates the proposal and gets a link. To show the registration inside a product, add one for the page or for the app. Without it, the person opens the link in the browser.

Install with the command of the guide. For the languages that install from GitHub, the README of this repository uses another address. If a Go project already uses that address, keep it and change the imports of the example.

| Where it runs    | Package                          | Guide                                                                                |
| ---------------- | -------------------------------- | ------------------------------------------------------------------------------------ |
| Server, Node.js  | `@payzu/onboarding`              | https://raw.githubusercontent.com/payzu/payzu-onboarding-node/main/AGENTS.md         |
| Server, Python   | `payzu-onboarding`               | https://raw.githubusercontent.com/payzu/payzu-onboarding-python/main/AGENTS.md       |
| Server, PHP      | `payzu/onboarding`               | https://raw.githubusercontent.com/payzu/payzu-onboarding-php/main/AGENTS.md          |
| Server, Ruby     | `payzu-onboarding`               | https://raw.githubusercontent.com/payzu/payzu-onboarding-ruby/main/AGENTS.md         |
| Server, Java     | `br.com.payzu:payzu-onboarding`  | https://raw.githubusercontent.com/payzu/payzu-onboarding-java/main/AGENTS.md         |
| Server, Go       | `payzu-onboarding-go`            | https://raw.githubusercontent.com/payzu/payzu-onboarding-go/main/AGENTS.md           |
| Web page, React  | `@payzu/onboarding-web`          | https://raw.githubusercontent.com/payzu/payzu-onboarding-web/main/AGENTS.md          |
| React Native app | `@payzu/onboarding-react-native` | https://raw.githubusercontent.com/payzu/payzu-onboarding-react-native/main/AGENTS.md |
| iOS app          | `PayZuOnboarding`                | https://raw.githubusercontent.com/payzu/payzu-onboarding-ios/main/AGENTS.md          |
| Android app      | `br.com.payzu:onboarding`        | https://raw.githubusercontent.com/payzu/payzu-onboarding-android/main/AGENTS.md      |

To operate the onboarding in a conversation, without writing code, use the MCP server: https://raw.githubusercontent.com/payzu/payzu-onboarding-mcp/main/AGENTS.md

## In this repository

- `PayZuAI/payzu-onboarding` is a distribution: each version replaces everything there, so a change sent to it is lost.
- `openapi.json` is the contract. The types in `packages/*/` come from it.
- The examples are in `examples/`.
