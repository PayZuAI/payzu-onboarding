package br.com.payzu.onboarding.bridge

/** A etapa em que a jornada está. */
public data class StepInfo(
  public val step: String,
  public val stepType: String,
  public val position: Int,
  public val total: Int,
  public val viewport: Viewport,
)
