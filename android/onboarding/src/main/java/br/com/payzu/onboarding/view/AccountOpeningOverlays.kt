package br.com.payzu.onboarding.view

import android.content.Context
import android.view.View
import br.com.payzu.onboarding.web.PageFailure

/** As camadas que cobrem a WebView enquanto a página carrega ou quando não carrega. */
public interface AccountOpeningOverlays {
  public fun loading(context: Context): View

  public fun failure(
    context: Context,
    failure: PageFailure,
    retry: () -> Unit,
  ): View
}
