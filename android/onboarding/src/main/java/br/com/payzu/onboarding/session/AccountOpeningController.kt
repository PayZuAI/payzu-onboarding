package br.com.payzu.onboarding.session

import br.com.payzu.onboarding.bridge.AccountOpeningEvent
import br.com.payzu.onboarding.navigation.EmbedUrl
import br.com.payzu.onboarding.navigation.ReturnHint
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * O estado de uma jornada na tela, como uma folha de pagamento: [present] busca a sessão no seu backend e abre; os
 * eventos movem [state]; [dismiss] fecha. O desfecho da proposta chega ao backend por callback. Use na thread
 * principal.
 */
public class AccountOpeningController(
  private val fetchSession: suspend () -> AccountOpeningSession,
) {
  private val mutableState = MutableStateFlow<AccountOpeningState>(AccountOpeningState.Idle)
  private val mutableSession = MutableStateFlow<AccountOpeningSession?>(null)
  private val mutableLastEvent = MutableStateFlow<AccountOpeningEvent?>(null)
  private var generation = 0

  public val state: StateFlow<AccountOpeningState> = mutableState.asStateFlow()
  public val session: StateFlow<AccountOpeningSession?> = mutableSession.asStateFlow()
  public val lastEvent: StateFlow<AccountOpeningEvent?> = mutableLastEvent.asStateFlow()
  public var onEvent: ((AccountOpeningEvent) -> Unit)? = null

  /**
   * Busca uma sessão e abre. A `embedUrl` que não é de app vira [AccountOpeningState.Failed] com
   * [AccountOpeningException.InvalidEmbedUrl] antes de abrir; uma sessão que chega depois de [dismiss] ou de outro
   * [present] é descartada.
   */
  public suspend fun present() {
    generation += 1
    val current = generation
    mutableState.value = AccountOpeningState.Loading
    val next =
      try {
        fetchSession().also { EmbedUrl.parse(it.url) }
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failure: AccountOpeningException) {
        fail(failure, current)
        return
      } catch (failure: Exception) {
        fail(AccountOpeningException.SessionFailed(failure), current)
        return
      }
    if (generation != current) return
    mutableSession.value = next
    mutableState.value = AccountOpeningState.Open
  }

  /** Uma abertura que falha não deixa a sessão anterior publicada. */
  private fun fail(
    failure: AccountOpeningException,
    current: Int,
  ) {
    if (generation != current) return
    mutableSession.value = null
    mutableState.value = AccountOpeningState.Failed(failure)
  }

  public fun dismiss() {
    generation += 1
    mutableSession.value = null
    mutableState.value = AccountOpeningState.Idle
  }

  /** A página na tela é a desta sessão: depois de [dismiss] ou durante outro [present], o que a antiga diz é ignorado. */
  private val isLive: Boolean
    get() =
      when (mutableState.value) {
        AccountOpeningState.Open, is AccountOpeningState.Submitted, is AccountOpeningState.Decided,
        is AccountOpeningState.Closed,
        -> true
        AccountOpeningState.Idle, AccountOpeningState.Loading, is AccountOpeningState.Failed,
        is AccountOpeningState.Returned,
        -> false
      }

  public fun handle(event: AccountOpeningEvent) {
    if (!isLive) return
    mutableLastEvent.value = event
    when (val kind = event.kind) {
      AccountOpeningEvent.Kind.Submitted -> mutableState.value = AccountOpeningState.Submitted(event.proposalId)
      is AccountOpeningEvent.Kind.Decided ->
        mutableState.value =
          AccountOpeningState.Decided(kind.status, event.proposalId)
      is AccountOpeningEvent.Kind.Closed -> mutableState.value = AccountOpeningState.Closed(kind.reason)
      AccountOpeningEvent.Kind.Ready,
      is AccountOpeningEvent.Kind.Step,
      AccountOpeningEvent.Kind.SessionRequired,
      is AccountOpeningEvent.Kind.ExternalLink,
      is AccountOpeningEvent.Kind.Error,
      -> Unit
    }
    onEvent?.invoke(event)
  }

  public fun handleReturn(hint: ReturnHint) {
    if (!isLive) return
    mutableState.value = AccountOpeningState.Returned(hint)
  }
}
