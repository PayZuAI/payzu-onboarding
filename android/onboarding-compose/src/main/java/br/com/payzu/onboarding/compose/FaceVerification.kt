package br.com.payzu.onboarding.compose

import android.Manifest
import android.content.Context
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import br.com.payzu.onboarding.face.FaceVerificationController
import br.com.payzu.onboarding.face.FaceVerificationEvent
import br.com.payzu.onboarding.face.FaceVerificationListener
import br.com.payzu.onboarding.face.FaceVerificationOptions
import br.com.payzu.onboarding.face.FaceVerificationSession
import br.com.payzu.onboarding.face.FaceVerificationView
import br.com.payzu.onboarding.navigation.ExternalLinkHandling
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.navigation.openInSystemBrowser
import br.com.payzu.onboarding.web.CameraPermissionRequester
import br.com.payzu.onboarding.web.PageFailure
import br.com.payzu.onboarding.web.PageState

/**
 * A verificação facial dentro do app em tela cheia. Limpa o armazenamento da WebView por sessão e encerra a tentativa
 * imediatamente com [br.com.payzu.onboarding.bridge.ClosedReason.CANCELED] em `ON_STOP` (preservando o diálogo de
 * permissão de câmera que dispara apenas `ON_PAUSE`).
 */
@Composable
public fun FaceVerification(
  session: FaceVerificationSession,
  onEvent: (FaceVerificationEvent) -> Unit,
  modifier: Modifier = Modifier,
  onReturn: (ReturnHint) -> Unit = {},
  options: FaceVerificationOptions = FaceVerificationOptions(),
  loading: @Composable () -> Unit = { AccountOpeningLoading() },
  failure: @Composable (PageFailure, () -> Unit) -> Unit = { reason, retry -> AccountOpeningFailure(reason, retry) },
) {
  val context = LocalContext.current
  val lifecycleOwner = LocalLifecycleOwner.current
  val latestOnEvent by rememberUpdatedState(onEvent)
  val latestOnReturn by rememberUpdatedState(onReturn)
  val pending = remember { PendingFaceCameraResult() }
  val camera =
    rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
      pending.camera?.invoke(granted)
      pending.camera = null
    }
  val view =
    remember(context) {
      FaceVerificationView(context).apply {
        overlays = null
        listener =
          object : FaceVerificationListener {
            override fun onEvent(event: FaceVerificationEvent) = latestOnEvent(event)

            override fun onReturn(hint: ReturnHint) = latestOnReturn(hint)
          }
      }
    }
  val latestOptions by rememberUpdatedState(options)
  val defaultCamera =
    remember {
      CameraPermissionRequester { onResult ->
        pending.camera = onResult
        camera.launch(Manifest.permission.CAMERA)
      }
    }
  DisposableEffect(view, session) {
    view.load(session, liveFaceOptions(context, { latestOptions }, defaultCamera))
    onDispose {
      pending.cancel()
      view.destroy()
    }
  }
  DisposableEffect(lifecycleOwner, view) {
    val observer =
      LifecycleEventObserver { _, event ->
        if (event == Lifecycle.Event.ON_STOP) {
          view.cancelForBackground()
        }
      }
    lifecycleOwner.lifecycle.addObserver(observer)
    onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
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

/** O controlador da verificação facial, vivo enquanto a tela estiver; [fetchSession] sempre a última versão. */
@Composable
public fun rememberFaceVerificationController(
  fetchSession: suspend () -> FaceVerificationSession,
): FaceVerificationController {
  val latest by rememberUpdatedState(fetchSession)
  return remember { FaceVerificationController { latest() } }
}

private fun liveFaceOptions(
  context: Context,
  current: () -> FaceVerificationOptions,
  defaultCamera: CameraPermissionRequester,
): FaceVerificationOptions =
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
        (current().cameraPermissionRequester ?: defaultCamera).request(onResult)
      },
  )

private class PendingFaceCameraResult {
  var camera: ((Boolean) -> Unit)? = null

  fun cancel() {
    camera?.invoke(false)
    camera = null
  }
}
