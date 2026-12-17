package br.com.payzu.onboarding.sample

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import br.com.payzu.onboarding.compose.AccountOpening
import br.com.payzu.onboarding.compose.rememberAccountOpeningController
import br.com.payzu.onboarding.session.AccountOpeningSession
import br.com.payzu.onboarding.session.AccountOpeningState
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    setContent { MaterialTheme { SampleScreen() } }
  }
}

/** O app de exemplo recebe apenas um link de sandbox. Em produção, obtenha-o da sessão autenticada no servidor. */
@Composable
private fun SampleScreen() {
  var embedUrl by remember { mutableStateOf("") }
  val controller = rememberAccountOpeningController { AccountOpeningSession(embedUrl.trim()) }
  val state by controller.state.collectAsState()
  val session by controller.session.collectAsState()
  val scope = rememberCoroutineScope()
  val current = session
  val inProgress =
    state == AccountOpeningState.Open ||
      state is AccountOpeningState.Submitted ||
      state is AccountOpeningState.Decided
  if (inProgress && current != null) {
    BackHandler { controller.dismiss() }
    AccountOpening(
      session = current,
      onEvent = controller::handle,
      onReturn = controller::handleReturn,
      modifier = Modifier.fillMaxSize(),
    )
    return
  }
  Column(
    Modifier
      .fillMaxSize()
      .safeDrawingPadding()
      .padding(20.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    Text("Abertura de conta (exemplo)", style = MaterialTheme.typography.titleLarge)
    Text("Use apenas a embedUrl de sandbox gerada para o app.")
    OutlinedTextField(
      value = embedUrl,
      onValueChange = { embedUrl = it },
      modifier = Modifier.fillMaxWidth(),
      singleLine = true,
      visualTransformation = PasswordVisualTransformation(),
      placeholder = { Text("https://…/embed/…?h=app&s=…") },
    )
    Button(
      onClick = {
        scope.launch {
          val submitted = embedUrl
          controller.present()
          if (controller.state.value == AccountOpeningState.Open && embedUrl == submitted) embedUrl = ""
        }
      },
      enabled = embedUrl.isNotBlank() && state != AccountOpeningState.Loading,
    ) {
      Text("Abrir cadastro")
    }
    when (state) {
      is AccountOpeningState.Returned, is AccountOpeningState.Closed ->
        Text("Cadastro encerrado. Consulte a situação da proposta no seu servidor.")
      is AccountOpeningState.Failed -> Text("Confira o link de sandbox e tente novamente.")
      else -> Unit
    }
  }
}
