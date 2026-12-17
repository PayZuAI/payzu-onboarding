package br.com.payzu.onboarding;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Collections;
import java.util.Map;

/**
 * Toda recusa do SDK: da API (Problem Details), da troca de token, da rede ou de um callback sem
 * assinatura válida. Decida por {@link #getCode()} (estável, em snake_case), nunca pela mensagem.
 */
public final class AccountOpeningException extends RuntimeException {
  private static final long serialVersionUID = 1L;
  private static final ObjectMapper JSON = new ObjectMapper();

  /** De onde veio a recusa. */
  public enum Kind {
    API,
    AUTH,
    NETWORK,
    INVALID_REQUEST
  }

  private final Kind kind;
  private final int status;
  private final String code;
  private final String requestId;
  private final transient Map<String, Object> problem;

  public AccountOpeningException(
      String message,
      Kind kind,
      int status,
      String code,
      String requestId,
      Map<String, Object> problem,
      Throwable cause) {
    super(message, cause);
    this.kind = kind;
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.problem = problem == null ? null : Collections.unmodifiableMap(problem);
  }

  static AccountOpeningException of(Kind kind, String message, Throwable cause) {
    return new AccountOpeningException(message, kind, 0, null, null, null, cause);
  }

  static AccountOpeningException fromProblem(int status, String body, Throwable cause) {
    Map<String, Object> problem = parse(body);
    String detail = text(problem, "detail");
    String message = detail != null ? detail : "A API respondeu " + status + ".";
    return new AccountOpeningException(
        message,
        Kind.API,
        status,
        text(problem, "code"),
        text(problem, "requestId"),
        problem,
        cause);
  }

  static Map<String, Object> parse(String body) {
    if (body == null || body.isEmpty()) return null;
    try {
      return JSON.readValue(body, new TypeReference<Map<String, Object>>() {});
    } catch (Exception notAnObject) {
      return null;
    }
  }

  static String text(Map<String, Object> problem, String key) {
    Object value = problem == null ? null : problem.get(key);
    return value instanceof String ? (String) value : null;
  }

  public Kind getKind() {
    return kind;
  }

  /** O status HTTP; 0 quando a chamada não chegou à API. */
  public int getStatus() {
    return status;
  }

  public String getCode() {
    return code;
  }

  public String getRequestId() {
    return requestId;
  }

  /**
   * O corpo da recusa como a API mandou, com os campos extras ({@code errors}, {@code
   * currentVersion}...).
   */
  public Map<String, Object> getProblem() {
    return problem;
  }
}
