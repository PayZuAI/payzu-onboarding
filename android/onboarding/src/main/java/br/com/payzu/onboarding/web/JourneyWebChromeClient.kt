package br.com.payzu.onboarding.web

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import androidx.core.content.ContextCompat

/**
 * Câmera e microfone para a captura (origem `https`, pela política; a câmera pede a permissão ao sistema quando o
 * app ainda não a tem) e o seletor de arquivo do envio de documentos, pelo [FileChooserLauncher] do app.
 */
internal class JourneyWebChromeClient(
  private val context: Context,
  private val model: AccountOpeningWebModel,
) : WebChromeClient() {
  override fun onPermissionRequest(request: PermissionRequest) {
    val wantsVideo = PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources
    val wantsAudio = PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources
    if (!wantsVideo && !wantsAudio) {
      request.deny()
      return
    }
    val type =
      when {
        wantsVideo && wantsAudio -> CapturePermissionPolicy.MediaType.CAMERA_AND_MICROPHONE
        wantsVideo -> CapturePermissionPolicy.MediaType.CAMERA
        else -> CapturePermissionPolicy.MediaType.MICROPHONE
      }
    val origin = request.origin
    if (model.permissionPolicy.decision(origin.scheme, origin.host, type) != CapturePermissionPolicy.Decision.GRANT) {
      request.deny()
      return
    }
    val resources = request.resources.filter { it in CAPTURE_RESOURCES }.toTypedArray()
    if (!wantsVideo || granted(Manifest.permission.CAMERA)) {
      request.grant(resources)
      return
    }
    val requester = model.options.cameraPermissionRequester
    if (requester == null) {
      request.deny()
      return
    }
    requester.request { allowed -> if (allowed) request.grant(resources) else request.deny() }
  }

  override fun onShowFileChooser(
    webView: WebView,
    filePathCallback: ValueCallback<Array<Uri>>,
    fileChooserParams: FileChooserParams,
  ): Boolean {
    val launcher = model.options.fileChooserLauncher ?: return false
    launcher.launch(fileChooserParams) { uris -> filePathCallback.onReceiveValue(uris) }
    return true
  }

  private fun granted(permission: String): Boolean =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  private companion object {
    val CAPTURE_RESOURCES = setOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE, PermissionRequest.RESOURCE_AUDIO_CAPTURE)
  }
}
