package br.com.payzu.onboarding.web

/**
 * Quem pede câmera ou microfone dentro desta WebView é a jornada ou um quadro que ela embutiu (a captura): origem
 * `https` ganha a câmera; o microfone segue [CapturePermission].
 */
public data class CapturePermissionPolicy(
  public val microphone: CapturePermission,
  public val microphoneDeclared: Boolean,
  public val allowsInsecureLocalhost: Boolean = false,
) {
  public enum class Decision {
    GRANT,
    DENY,
    PROMPT,
  }

  public enum class MediaType {
    CAMERA,
    MICROPHONE,
    CAMERA_AND_MICROPHONE,
  }

  public fun decision(
    scheme: String?,
    host: String?,
    type: MediaType,
  ): Decision {
    if (!isSecure(scheme, host)) return Decision.DENY
    return when (type) {
      MediaType.CAMERA -> Decision.GRANT
      MediaType.MICROPHONE, MediaType.CAMERA_AND_MICROPHONE -> if (microphoneAllowed) Decision.GRANT else Decision.DENY
    }
  }

  private val microphoneAllowed: Boolean
    get() =
      when (microphone) {
        CapturePermission.GRANT -> true
        CapturePermission.DENY -> false
        CapturePermission.AUTOMATIC -> microphoneDeclared
      }

  private fun isSecure(
    scheme: String?,
    host: String?,
  ): Boolean {
    if (scheme?.lowercase() == "https") return true
    if (!allowsInsecureLocalhost || scheme?.lowercase() != "http") return false
    return host == "localhost" || host == "127.0.0.1"
  }
}
