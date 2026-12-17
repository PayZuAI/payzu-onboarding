/// A página da jornada dentro da WebView: carregando, pronta ou com falha (com "Tentar novamente").
public enum PageState: Equatable, Sendable {
  case loading
  case ready
  case failed(PageFailure)
}
