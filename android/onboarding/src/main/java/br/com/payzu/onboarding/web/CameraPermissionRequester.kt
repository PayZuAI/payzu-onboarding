package br.com.payzu.onboarding.web

/** Pede `CAMERA` ao sistema (a captura precisa e o app ainda não tem) e responde na thread principal. */
public fun interface CameraPermissionRequester {
  public fun request(onResult: (granted: Boolean) -> Unit)
}
