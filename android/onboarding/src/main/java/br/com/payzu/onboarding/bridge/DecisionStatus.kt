package br.com.payzu.onboarding.bridge

/** Decisão tomada no próprio envio da proposta. */
@JvmInline
public value class DecisionStatus(
  public val rawValue: String,
) {
  public companion object {
    public val APPROVED: DecisionStatus = DecisionStatus("APPROVED")
    public val REPROVED: DecisionStatus = DecisionStatus("REPROVED")
  }
}
