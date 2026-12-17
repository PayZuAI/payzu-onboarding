package br.com.payzu.onboarding.web

import android.content.Context
import br.com.payzu.onboarding.R

/** Falhas que "Tentar novamente" resolve; as outras pedem outra `embedUrl` ou outro aparelho. */
public val PageFailure.retryable: Boolean
  get() =
    when (this) {
      is PageFailure.Network, is PageFailure.Http, PageFailure.Ssl, PageFailure.RendererGone -> true
      PageFailure.InvalidEmbedUrl, PageFailure.WebViewUnavailable -> false
    }

/** O texto de apoio da tela de falha padrão. */
public fun PageFailure.hint(context: Context): String =
  when (this) {
    is PageFailure.Network -> context.getString(R.string.payzu_onboarding_hint_network)
    is PageFailure.Http -> context.getString(R.string.payzu_onboarding_hint_http, status)
    PageFailure.Ssl -> context.getString(R.string.payzu_onboarding_hint_ssl)
    PageFailure.RendererGone -> context.getString(R.string.payzu_onboarding_hint_renderer_gone)
    PageFailure.InvalidEmbedUrl -> context.getString(R.string.payzu_onboarding_hint_invalid_embed_url)
    PageFailure.WebViewUnavailable -> context.getString(R.string.payzu_onboarding_hint_webview_unavailable)
  }
