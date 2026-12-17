package br.com.payzu.onboarding.compose

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import br.com.payzu.onboarding.R
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.hint
import br.com.payzu.onboarding.web.retryable

private val SPACING = 12.dp
private val PADDING = 24.dp

/** A tela padrão enquanto a página carrega. Troque pela sua com o parâmetro `loading`. */
@Composable
public fun AccountOpeningLoading(modifier: Modifier = Modifier) {
  Overlay(modifier) {
    CircularProgressIndicator()
    Text(stringResource(R.string.payzu_onboarding_loading), color = MaterialTheme.colorScheme.onSurfaceVariant)
  }
}

/** A tela padrão quando a página não carrega, com "Tentar novamente". Troque pela sua com o parâmetro `failure`. */
@Composable
public fun AccountOpeningFailure(
  failure: PageFailure,
  retry: () -> Unit,
  modifier: Modifier = Modifier,
) {
  val context = LocalContext.current
  Overlay(modifier) {
    Text(
      stringResource(R.string.payzu_onboarding_failure_title),
      style = MaterialTheme.typography.titleMedium,
      textAlign = TextAlign.Center,
    )
    Text(failure.hint(context), color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
    if (failure.retryable) {
      Button(onClick = retry) { Text(stringResource(R.string.payzu_onboarding_retry)) }
    }
  }
}

@Composable
private fun Overlay(
  modifier: Modifier,
  content: @Composable () -> Unit,
) {
  Column(
    modifier
      .fillMaxSize()
      .background(MaterialTheme.colorScheme.background)
      .padding(PADDING),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(SPACING, Alignment.CenterVertically),
  ) {
    content()
  }
}
