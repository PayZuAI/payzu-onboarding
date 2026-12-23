package br.com.payzu.onboarding.face

import br.com.payzu.onboarding.bridge.ClosedReason
import br.com.payzu.onboarding.navigation.EmbedUrl
import br.com.payzu.onboarding.navigation.ReturnHint
import br.com.payzu.onboarding.session.AccountOpeningException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * O estado de uma verificação facial na tela: [present] busca a sessão no seu backend e abre; os eventos movem
 * [state]; ir para segundo plano encerra imediatamente com [ClosedReason.CANCELED]; [dismiss] limpa. Use na thread
 * principal.
 */
public class FaceVerificationController(
  private val fetchSession: suspend () -> FaceVerificationSession,
) {
  private val mutableState = MutableStateFlow<FaceVerificationState>(FaceVerificationState.Idle)
  private val mutableSession = MutableStateFlow<FaceVerificationSession?>(null)
  private val mutableLastEvent = MutableStateFlow<FaceVerificationEvent?>(null)
  private val backgroundCanceledGenerations = mutableSetOf<Int>()
  private var generation = 0
  private var hasPageError = false

  public val state: StateFlow<FaceVerificationState> = mutableState.asStateFlow()
  public val session: StateFlow<FaceVerificationSession?> = mutableSession.asStateFlow()
  public val lastEvent: StateFlow<FaceVerificationEvent?> = mutableLastEvent.asStateFlow()
  public var onEvent: ((FaceVerificationEvent) -> Unit)? = null
  internal var cancelNotifier: (String) -> Unit = { FaceVerificationCancelClient.sendBestEffort(it) }

  /**
   * Busca uma sessão e abre. Uma URL que não é de app vira [FaceVerificationState.Failed] com
   * [AccountOpeningException.InvalidEmbedUrl] antes de abrir; uma sessão que chega depois de [dismiss],
   * [cancelForBackground] ou de outro [present] é descartada.
   */
  public suspend fun present() {
    generation += 1
    val current = generation
    hasPageError = false
    mutableSession.value = null
    mutableState.value = FaceVerificationState.Loading
    val next =
      try {
        fetchSession()
      } catch (cancelled: CancellationException) {
        backgroundCanceledGenerations.remove(current)
        throw cancelled
      } catch (failure: AccountOpeningException) {
        backgroundCanceledGenerations.remove(current)
        fail(failure, current)
        return
      } catch (failure: Exception) {
        backgroundCanceledGenerations.remove(current)
        fail(AccountOpeningException.SessionFailed(failure), current)
        return
      }
    if (backgroundCanceledGenerations.remove(current)) {
      cancelNotifier(next.url)
      return
    }
    try {
      EmbedUrl.parse(next.url)
    } catch (failure: AccountOpeningException) {
      fail(failure, current)
      return
    }
    if (generation != current) return
    mutableSession.value = next
    mutableState.value = FaceVerificationState.Open
  }

  private fun fail(
    failure: AccountOpeningException,
    current: Int,
  ) {
    if (generation != current) return
    mutableSession.value = null
    mutableState.value = FaceVerificationState.Failed(failure)
  }

  public fun dismiss() {
    generation += 1
    mutableSession.value = null
    mutableState.value = FaceVerificationState.Idle
  }

  private val isLive: Boolean
    get() = mutableState.value == FaceVerificationState.Open

  public fun handle(event: FaceVerificationEvent) {
    if (!isLive) return
    mutableLastEvent.value = event
    val kind = event.kind
    if (kind is FaceVerificationEvent.Kind.Error) hasPageError = true
    if (kind is FaceVerificationEvent.Kind.Closed) {
      mutableSession.value = null
      mutableState.value = FaceVerificationState.Closed(kind.reason)
    }
    onEvent?.invoke(event)
  }

  public fun handleReturn(hint: ReturnHint) {
    if (!isLive) return
    mutableSession.value = null
    mutableState.value = FaceVerificationState.Returned(hint)
  }

  /** Cancela imediatamente a tentativa aberta ou em carregamento quando a tela vai para segundo plano. */
  public fun cancelForBackground() {
    if (mutableState.value == FaceVerificationState.Loading) {
      backgroundCanceledGenerations.add(generation)
      generation += 1
      mutableSession.value = null
      val event =
        FaceVerificationEvent(
          verificationId = null,
          kind = FaceVerificationEvent.Kind.Closed(ClosedReason.CANCELED),
        )
      mutableLastEvent.value = event
      mutableState.value = FaceVerificationState.Closed(ClosedReason.CANCELED)
      onEvent?.invoke(event)
      return
    }
    if (!isLive) return
    val active = mutableSession.value
    if (active != null && !hasPageError) cancelNotifier(active.url)
    handle(
      FaceVerificationEvent(
        verificationId = active?.verificationId,
        kind = FaceVerificationEvent.Kind.Closed(ClosedReason.CANCELED),
      ),
    )
  }
}
