package br.com.payzu.onboarding.view

import android.content.Context
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import br.com.payzu.onboarding.R
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.hint
import br.com.payzu.onboarding.web.retryable

/** As camadas padrão: um indicador com "Carregando…" e a tela de falha com "Tentar novamente". */
internal object DefaultOverlays : AccountOpeningOverlays {
  private const val PADDING_DP = 24f
  private const val SPACING_DP = 12f

  override fun loading(context: Context): View =
    column(context).apply {
      addView(ProgressBar(context))
      addView(label(context, context.getString(R.string.payzu_onboarding_loading)))
    }

  override fun failure(
    context: Context,
    failure: PageFailure,
    retry: () -> Unit,
  ): View =
    column(context).apply {
      addView(label(context, context.getString(R.string.payzu_onboarding_failure_title)))
      addView(label(context, failure.hint(context)))
      if (failure.retryable) {
        addView(
          Button(context).apply {
            text = context.getString(R.string.payzu_onboarding_retry)
            setOnClickListener { retry() }
          },
        )
      }
    }

  private fun column(context: Context): LinearLayout =
    LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      isClickable = true
      setBackgroundColor(themeColor(context, android.R.attr.colorBackground))
      val padding = dp(context, PADDING_DP)
      setPadding(padding, padding, padding, padding)
      showDividers = LinearLayout.SHOW_DIVIDER_MIDDLE
      dividerPadding = dp(context, SPACING_DP)
    }

  private fun label(
    context: Context,
    text: String,
  ): TextView =
    TextView(context).apply {
      this.text = text
      gravity = Gravity.CENTER
      val spacing = dp(context, SPACING_DP)
      setPadding(0, spacing, 0, 0)
    }

  private fun themeColor(
    context: Context,
    attribute: Int,
  ): Int {
    val value = TypedValue()
    context.theme.resolveAttribute(attribute, value, true)
    return value.data
  }

  private fun dp(
    context: Context,
    value: Float,
  ): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, context.resources.displayMetrics).toInt()
}
