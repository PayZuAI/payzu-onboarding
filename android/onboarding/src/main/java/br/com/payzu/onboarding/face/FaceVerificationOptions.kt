package br.com.payzu.onboarding.face

import br.com.payzu.onboarding.navigation.ExternalLinkHandling
import br.com.payzu.onboarding.web.AccountOpeningOptions
import br.com.payzu.onboarding.web.CameraPermissionRequester
import br.com.payzu.onboarding.web.CapturePermission

/**
 * Ajustes da verificação facial no app. Por padrão nega microfone e não expõe seletor de arquivos.
 *
 * Para isolar cada tentativa no Android, a [FaceVerificationView] limpa `WebStorage` e `CookieManager` da WebView do
 * processo antes de carregar a sessão e ao encerrar.
 */
public data class FaceVerificationOptions(
  /** Sobrescreve a URL de retorno assinada na URL da sessão (`ret`). */
  public val returnUrl: String? = null,
  public val microphone: CapturePermission = CapturePermission.DENY,
  public val externalLinks: ExternalLinkHandling = ExternalLinkHandling.SystemBrowser,
  /** Liga a inspeção pelo Chrome (`chrome://inspect`). Só em builds de desenvolvimento. */
  public val isInspectable: Boolean = false,
  /** Pede `CAMERA` ao sistema quando a captura precisa e o app ainda não tem; sem ele, a câmera é negada. */
  public val cameraPermissionRequester: CameraPermissionRequester? = null,
) {
  internal fun toAccountOpeningOptions(): AccountOpeningOptions =
    AccountOpeningOptions(
      returnUrl = returnUrl,
      microphone = microphone,
      externalLinks = externalLinks,
      isInspectable = isInspectable,
      cameraPermissionRequester = cameraPermissionRequester,
      fileChooserLauncher = null,
    )
}
