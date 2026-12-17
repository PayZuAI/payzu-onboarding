package br.com.payzu.onboarding.web

/**
 * Microfone na captura: concedido só quando o app já tem `RECORD_AUDIO` ([AUTOMATIC]), sempre ([GRANT]) ou nunca
 * ([DENY]). A câmera é sempre concedida à página (pedindo a permissão ao sistema quando o app ainda não a tem).
 */
public enum class CapturePermission {
  AUTOMATIC,
  GRANT,
  DENY,
}
