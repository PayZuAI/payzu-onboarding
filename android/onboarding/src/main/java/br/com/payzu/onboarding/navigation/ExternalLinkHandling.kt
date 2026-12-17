package br.com.payzu.onboarding.navigation

/** Como abrir um link que sai da jornada (ajuda, termos): no navegador do sistema ou do jeito do app. */
public sealed interface ExternalLinkHandling {
  public data object SystemBrowser : ExternalLinkHandling

  public class Custom(
    public val open: (String) -> Unit,
  ) : ExternalLinkHandling
}
