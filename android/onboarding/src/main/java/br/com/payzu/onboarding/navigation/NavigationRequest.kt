package br.com.payzu.onboarding.navigation

/** Uma navegação que a WebView quer fazer. [isTopFrame] nulo é tratado como quadro principal, o lado seguro. */
public data class NavigationRequest(
  public val url: String,
  public val isTopFrame: Boolean? = null,
)
