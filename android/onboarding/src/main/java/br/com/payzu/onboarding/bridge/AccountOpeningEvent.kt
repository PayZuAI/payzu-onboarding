package br.com.payzu.onboarding.bridge

/**
 * O que a jornada conta ao app sobre a tela. É dica de interface: o estado da proposta chega ao seu backend por
 * callback e pode ser relido na API.
 */
public data class AccountOpeningEvent(
  public val proposalId: String?,
  public val kind: Kind,
) {
  public sealed interface Kind {
    public data object Ready : Kind

    public data class Step(
      public val info: StepInfo,
    ) : Kind

    public data object SessionRequired : Kind

    public data object Submitted : Kind

    public data class Decided(
      public val status: DecisionStatus,
    ) : Kind

    public data class Closed(
      public val reason: ClosedReason,
    ) : Kind

    public data class ExternalLink(
      public val url: String,
    ) : Kind

    public data class Error(
      public val code: String,
    ) : Kind
  }
}
