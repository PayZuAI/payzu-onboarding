package br.com.payzu.onboarding.face

import br.com.payzu.onboarding.navigation.ReturnHint

/** Quem ouve a verificação facial numa Activity ou Fragment. */
public interface FaceVerificationListener {
  public fun onEvent(event: FaceVerificationEvent)

  public fun onReturn(hint: ReturnHint) {}
}
