package br.com.payzu.onboarding;

import java.util.Map;

/**
 * Evento que esta versão ainda não conhece (eventos novos podem chegar a qualquer momento):
 * assinatura e envelope conferidos, {@code event} como chegou e {@code data} sem tipo. Ignore-o e
 * responda 2xx.
 */
public final class UnknownCallback {
  private final String id;
  private final String event;
  private final String occurredAt;
  private final int attempt;
  private final Map<String, Object> proposal;
  private final Map<String, Object> data;

  UnknownCallback(
      String id,
      String event,
      String occurredAt,
      int attempt,
      Map<String, Object> proposal,
      Map<String, Object> data) {
    this.id = id;
    this.event = event;
    this.occurredAt = occurredAt;
    this.attempt = attempt;
    this.proposal = proposal;
    this.data = data;
  }

  public String getId() {
    return id;
  }

  public String getEvent() {
    return event;
  }

  public String getOccurredAt() {
    return occurredAt;
  }

  public int getAttempt() {
    return attempt;
  }

  public Map<String, Object> getProposal() {
    return proposal;
  }

  public Map<String, Object> getData() {
    return data;
  }
}
