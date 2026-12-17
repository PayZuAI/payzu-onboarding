package br.com.payzu.onboarding.compose

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.net.Uri
import android.webkit.WebChromeClient
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.navigation.ExternalLinkHandling
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.navigation.openInSystemBrowser
import br.com.payzu.onboarding.session.AccountOpeningController
import br.com.payzu.onboarding.session.AccountOpeningSession
import br.com.payzu.onboarding.view.AccountOpeningListener
import br.com.payzu.onboarding.view.AccountOpeningView
import br.com.payzu.onboarding.web.AccountOpeningOptions
import br.com.payzu.onboarding.web.CameraPermissionRequester
import br.com.payzu.onboarding.web.FileChooserLauncher
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.PageState

/**
 * A jornada dentro do app. Dê a tela inteira a ela: a captura abre em tela cheia dentro da página. A permissão de
 * câmera e o seletor de arquivo ficam ligados à Activity sozinhos, salvo quando [options] já traz os seus.
 *
 * Só uma [session] nova recarrega a página. [options] é lido quando a sessão abre; mudar depois não recarrega, e os
 * callbacks dele (câmera, arquivo, link externo) são sempre chamados na versão mais recente.
 */
@Composable
public fun AccountOpening(
  session: AccountOpeningSession,
  onEvent: (AccountOpeningEvent) -> Unit,
  onReturn: (ReturnHint) -> Unit,
  modifier: Modifier = Modifier,
  options: AccountOpeningOptions = AccountOpeningOptions(),
  loading: @Composable () -> Unit = { AccountOpeningLoading() },
  failure: @Composable (PageFailure, () -> Unit) -> Unit = { reason, retry -> AccountOpeningFailure(reason, retry) },
) {
  val context = LocalContext.current
  val latestOnEvent by rememberUpdatedState(onEvent)
  val latestOnReturn by rememberUpdatedState(onReturn)
  val pending = remember { PendingResults() }
  val fileChooser =
    rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
      val chosen = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
      pending.file?.invoke(chosen)
      pending.file = null
    }
  val camera =
    rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
      pending.camera?.invoke(granted)
      pending.camera = null
    }
  val view =
    remember(context) {
      AccountOpeningView(context).apply {
        overlays = null
        listener =
          object : AccountOpeningListener {
            override fun onEvent(event: AccountOpeningEvent) = latestOnEvent(event)

            override fun onReturn(hint: ReturnHint) = latestOnReturn(hint)
          }
      }
    }
  val latestOptions by rememberUpdatedState(options)
  val defaults =
    remember {
      DefaultCallbacks(
        camera = { onResult ->
          pending.camera = onResult
          camera.launch(Manifest.permission.CAMERA)
        },
        files = { params, onResult ->
          pending.file = onResult
          try {
            fileChooser.launch(params.createIntent())
          } catch (missing: ActivityNotFoundException) {
            pending.file = null
            onResult(null)
          }
        },
      )
    }
  DisposableEffect(view, session) {
    view.load(session, liveOptions(context, { latestOptions }, defaults))
    onDispose {
      pending.cancel()
      view.destroy()
    }
  }
  val state by view.pageState.collectAsState()
  Box(modifier) {
    AndroidView(factory = { view }, modifier = Modifier.fillMaxSize())
    when (val current = state) {
      PageState.Loading -> loading()
      is PageState.Failed -> failure(current.failure) { view.retry() }
      PageState.Ready -> Unit
    }
  }
}

/** O controlador de uma jornada, vivo enquanto a tela estiver; [fetchSession] sempre a última versão passada. */
@Composable
public fun rememberAccountOpeningController(
  fetchSession: suspend () -> AccountOpeningSession,
): AccountOpeningController {
  val latest by rememberUpdatedState(fetchSession)
  return remember { AccountOpeningController { latest() } }
}

private class DefaultCallbacks(
  val camera: CameraPermissionRequester,
  val files: FileChooserLauncher,
)

/**
 * As opções da sessão com callbacks que delegam, a cada chamada, à versão mais recente de [current]: link externo,
 * câmera e arquivo seguem o que o app passou por último, sem recarregar a página.
 */
private fun liveOptions(
  context: Context,
  current: () -> AccountOpeningOptions,
  defaults: DefaultCallbacks,
): AccountOpeningOptions =
  current().copy(
    externalLinks =
      ExternalLinkHandling.Custom { url ->
        when (val handling = current().externalLinks) {
          is ExternalLinkHandling.Custom -> handling.open(url)
          ExternalLinkHandling.SystemBrowser -> openInSystemBrowser(context, url)
        }
      },
    cameraPermissionRequester =
      CameraPermissionRequester { onResult ->
        (current().cameraPermissionRequester ?: defaults.camera).request(onResult)
      },
    fileChooserLauncher =
      FileChooserLauncher { params, onResult ->
        (current().fileChooserLauncher ?: defaults.files).launch(params, onResult)
      },
  )

/** O que a Activity ainda vai responder; a troca de sessão responde "nada" à página que sai e esquece. */
private class PendingResults {
  var file: ((Array<Uri>?) -> Unit)? = null
  var camera: ((Boolean) -> Unit)? = null

  fun cancel() {
    file?.invoke(null)
    camera?.invoke(false)
    file = null
    camera = null
  }
}
