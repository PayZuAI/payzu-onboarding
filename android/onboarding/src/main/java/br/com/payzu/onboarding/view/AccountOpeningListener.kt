package br.com.payzu.onboarding.view

import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.navigation.ReturnHint

/** Quem ouve a jornada numa tela com views. */
public interface AccountOpeningListener {
  public fun onEvent(event: AccountOpeningEvent)

  public fun onReturn(hint: ReturnHint)
}
