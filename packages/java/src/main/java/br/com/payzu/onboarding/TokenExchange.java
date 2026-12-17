package br.com.payzu.onboarding;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * Troca o ID token Google pelo token da API (RFC 8693) e o guarda até um minuto antes de vencer (um
 * token que vive menos de dois minutos, na metade da vida). Pedidos juntos esperam uma troca só.
 */
public final class TokenExchange implements Supplier<String> {
  private static final String GRANT_TYPE = "urn:ietf:params:oauth:grant-type:token-exchange";
  private static final String ID_TOKEN_TYPE = "urn:ietf:params:oauth:token-type:id_token";
  private static final Duration DEFAULT_LIFETIME = Duration.ofSeconds(900);
  private static final Duration RENEWAL_MARGIN = Duration.ofMinutes(1);
  private static final ObjectMapper JSON = new ObjectMapper();

  private final Supplier<String> idToken;
  private final URI endpoint;
  private final String audience;
  private final List<String> scopes;
  private final HttpClient http;
  private final Duration timeout;
  private final Clock clock;
  private String value;
  private Instant renewAt = Instant.MIN;

  TokenExchange(
      Supplier<String> idToken,
      String baseUrl,
      String audience,
      List<String> scopes,
      HttpClient http,
      Duration timeout,
      Clock clock) {
    this.idToken = idToken;
    this.endpoint = URI.create(baseUrl + "/oauth/token");
    this.audience = audience;
    this.scopes = scopes;
    this.http = http;
    this.timeout = timeout;
    this.clock = clock;
  }

  @Override
  public synchronized String get() {
    if (value != null && clock.instant().isBefore(renewAt)) return value;
    Map<String, Object> answer = exchange();
    Object expiresIn = answer.get("expires_in");
    Duration lifetime =
        expiresIn instanceof Number
            ? Duration.ofSeconds(Math.max(0, ((Number) expiresIn).longValue()))
            : DEFAULT_LIFETIME;
    Duration half = lifetime.dividedBy(2);
    Duration margin = RENEWAL_MARGIN.compareTo(half) < 0 ? RENEWAL_MARGIN : half;
    value = (String) answer.get("access_token");
    renewAt = clock.instant().plus(lifetime).minus(margin);
    return value;
  }

  private Map<String, Object> exchange() {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("grant_type", GRANT_TYPE);
    payload.put("subject_token_type", ID_TOKEN_TYPE);
    payload.put("subject_token", idToken.get());
    payload.put("audience", audience);
    if (scopes != null && !scopes.isEmpty()) payload.put("scope", String.join(" ", scopes));
    HttpResponse<String> response;
    try {
      HttpRequest request =
          HttpRequest.newBuilder(endpoint)
              .timeout(timeout)
              .header("content-type", "application/json")
              .header("accept", "application/json")
              .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(payload)))
              .build();
      response = http.send(request, HttpResponse.BodyHandlers.ofString());
    } catch (IOException error) {
      throw AccountOpeningException.of(
          AccountOpeningException.Kind.NETWORK, "A troca de token não chegou à API.", error);
    } catch (InterruptedException error) {
      Thread.currentThread().interrupt();
      throw AccountOpeningException.of(
          AccountOpeningException.Kind.NETWORK, "A troca de token foi interrompida.", error);
    }
    Map<String, Object> answer = AccountOpeningException.parse(response.body());
    if (response.statusCode() >= 300
        || answer == null
        || !(answer.get("access_token") instanceof String)) {
      throw new AccountOpeningException(
          "A troca de token falhou (" + response.statusCode() + ").",
          AccountOpeningException.Kind.AUTH,
          response.statusCode(),
          AccountOpeningException.text(answer, "error"),
          null,
          answer,
          null);
    }
    return answer;
  }
}
