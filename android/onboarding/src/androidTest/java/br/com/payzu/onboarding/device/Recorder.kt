package br.com.payzu.onboarding.device

import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.view.AccountOpeningListener
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

/** Guarda o que a jornada contou ao app, para o teste esperar por cada coisa. */
class Recorder : AccountOpeningListener {
  val events = LinkedBlockingQueue<AccountOpeningEvent>()
  val returns = LinkedBlockingQueue<ReturnHint>()
  val externalLinks = LinkedBlockingQueue<String>()

  override fun onEvent(event: AccountOpeningEvent) {
    events.add(event)
  }

  override fun onReturn(hint: ReturnHint) {
    returns.add(hint)
  }

  fun nextEvent(): AccountOpeningEvent? = events.poll(TIMEOUT_SECONDS, TimeUnit.SECONDS)

  fun nextReturn(): ReturnHint? = returns.poll(TIMEOUT_SECONDS, TimeUnit.SECONDS)

  fun nextExternalLink(): String? = externalLinks.poll(TIMEOUT_SECONDS, TimeUnit.SECONDS)

  companion object {
    const val TIMEOUT_SECONDS = 15L
  }
}
