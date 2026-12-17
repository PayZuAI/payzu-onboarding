package br.com.payzu.onboarding.bridge

/**
 * Por que o link deixou de abrir ou a sessão foi encerrada: venceu ([EXPIRED]), deixou de valer ([UNAVAILABLE]),
 * foi concluída ([COMPLETED]) ou cancelada ([CANCELED]).
 */
@JvmInline
public value class ClosedReason(
  public val rawValue: String,
) {
  public companion object {
    public val EXPIRED: ClosedReason = ClosedReason("expired")
    public val UNAVAILABLE: ClosedReason = ClosedReason("unavailable")
    public val CANCELED: ClosedReason = ClosedReason("canceled")
    public val COMPLETED: ClosedReason = ClosedReason("completed")
  }
}
