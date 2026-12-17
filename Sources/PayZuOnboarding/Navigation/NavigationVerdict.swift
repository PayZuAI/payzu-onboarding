/// O que fazer com uma navegação: seguir dentro da jornada, devolver o app (URL de retorno) ou abrir fora.
public enum NavigationVerdict: Equatable, Sendable {
  case allow
  case returnToApp
  case external
}
