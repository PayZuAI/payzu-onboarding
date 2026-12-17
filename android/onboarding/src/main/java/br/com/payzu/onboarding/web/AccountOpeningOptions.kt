package br.com.payzu.onboarding.web

import br.com.payzu.onboarding.navigation.ExternalLinkHandling

/** Ajustes de uma jornada no app. */
public data class AccountOpeningOptions(
  /** Sobrescreve a URL de retorno assinada na `embedUrl` (`ret`). */
  public val returnUrl: String? = null,
  public val microphone: CapturePermission = CapturePermission.AUTOMATIC,
  public val externalLinks: ExternalLinkHandling = ExternalLinkHandling.SystemBrowser,
  /** Liga a inspeção pelo Chrome (`chrome://inspect`). Só em builds de desenvolvimento. */
  public val isInspectable: Boolean = false,
  /** Pede `CAMERA` ao sistema quando a captura precisa e o app ainda não tem; sem ele, a câmera é negada. */
  public val cameraPermissionRequester: CameraPermissionRequester? = null,
  /** Abre o seletor de arquivo do envio de documentos; sem ele, a etapa de documentos não consegue enviar. */
  public val fileChooserLauncher: FileChooserLauncher? = null,
)
