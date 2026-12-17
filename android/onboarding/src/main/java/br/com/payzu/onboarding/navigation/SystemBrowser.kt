package br.com.payzu.onboarding.navigation

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.core.net.toUri

private val BROWSABLE_SCHEMES = setOf("http", "https", "mailto", "tel", "sms")

/** Abre [url] fora do app, só para link comum (`http(s)`, `mailto`, `tel`, `sms`); devolve se alguém abriu. */
public fun openInSystemBrowser(
  context: Context,
  url: String,
): Boolean {
  val uri = url.toUri()
  if (uri.scheme?.lowercase() !in BROWSABLE_SCHEMES) return false
  return try {
    context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    true
  } catch (missing: ActivityNotFoundException) {
    false
  }
}
