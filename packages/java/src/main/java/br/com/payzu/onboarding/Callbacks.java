package br.com.payzu.onboarding;

import br.com.payzu.onboarding.generated.ApiClient;
import br.com.payzu.onboarding.generated.model.CallbackEnvelope;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Verifica os callbacks que a API manda ao seu backend: assinatura, janela de tempo e formato de
 * cada evento.
 */
public final class Callbacks {
  public static final String SIGNATURE_HEADER = "X-Callback-Signature";
  public static final String TIMESTAMP_HEADER = "X-Callback-Timestamp";
  public static final String EVENT_HEADER = "X-Callback-Event";
  public static final String ID_HEADER = "X-Callback-Id";
  public static final Duration DEFAULT_TOLERANCE = Duration.ofMinutes(5);
  private static final String OUT_OF_WINDOW = "Callback com timestamp fora da janela aceita.";
  private static final ObjectMapper JSON = ApiClient.createDefaultObjectMapper();
  private static final String FACE_UPDATED = "face_authentication.updated";
  private static final Set<String> EVENTS =
      Set.of(
          "proposal.submitted",
          "proposal.waiting_data",
          "proposal.decided",
          "proposal.kyc_revoked",
          "proposal.closed",
          "account_opening.delivered",
          FACE_UPDATED);
  private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {};

  private Callbacks() {}

  /**
   * {@code sha256=} + HMAC-SHA256 de {@code <timestamp>.<corpo>}: o que a API manda em {@code
   * X-Callback-Signature}.
   */
  public static String sign(String secret, String timestamp, byte[] body) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      mac.update((timestamp + ".").getBytes(StandardCharsets.UTF_8));
      StringBuilder hex = new StringBuilder("sha256=");
      for (byte value : mac.doFinal(body)) hex.append(String.format(Locale.ROOT, "%02x", value));
      return hex.toString();
    } catch (NoSuchAlgorithmException | InvalidKeyException impossible) {
      throw new IllegalStateException(impossible);
    }
  }

  public static CallbackEnvelope verify(
      Map<String, List<String>> headers, byte[] body, String secret) {
    return verify(headers, body, secret, DEFAULT_TOLERANCE, Clock.systemUTC());
  }

  /**
   * Confere a assinatura sobre o corpo cru (antes de qualquer parse), recusa timestamp fora da
   * janela e devolve o envelope; {@link CallbackEnvelope#getActualInstance()} é o evento no tipo
   * dele ({@code CallbackProposalDecided}...) ou, para o que esta versão não conhece, um {@link
   * UnknownCallback}.
   */
  public static CallbackEnvelope verify(
      Map<String, List<String>> headers,
      byte[] body,
      String secret,
      Duration tolerance,
      Clock clock) {
    if (secret == null || secret.isEmpty()) throw refusal("Informe o segredo do callback.", null);
    if (headers == null || body == null)
      throw refusal("Callback sem cabeçalhos ou sem corpo.", null);
    String timestamp = header(headers, TIMESTAMP_HEADER);
    String signature = header(headers, SIGNATURE_HEADER);
    if (timestamp == null || signature == null)
      throw refusal("Callback sem assinatura ou sem timestamp.", null);
    long skew;
    try {
      skew =
          Math.abs(Math.subtractExact(clock.instant().getEpochSecond(), Long.parseLong(timestamp)));
    } catch (NumberFormatException | ArithmeticException invalid) {
      throw refusal(OUT_OF_WINDOW, invalid);
    }
    if (skew > tolerance.getSeconds()) throw refusal(OUT_OF_WINDOW, null);
    byte[] expected = sign(secret, timestamp, body).getBytes(StandardCharsets.UTF_8);
    if (!MessageDigest.isEqual(expected, signature.getBytes(StandardCharsets.UTF_8))) {
      throw refusal("Assinatura do callback não confere.", null);
    }
    try {
      JsonNode tree = JSON.readTree(body);
      if (keepsEnvelope(tree) && !EVENTS.contains(tree.path("event").textValue())) {
        return new UnknownEnvelope(unknownOf(tree));
      }
      if (!keepsPromise(tree)) throw refusal("Corpo do callback fora do formato.", null);
      CallbackEnvelope envelope = JSON.treeToValue(tree, CallbackEnvelope.class);
      if (envelope == null || envelope.getActualInstance() == null) {
        throw refusal("Corpo do callback fora do formato.", null);
      }
      return envelope;
    } catch (IOException | DateTimeParseException malformed) {
      throw refusal("Corpo do callback fora do formato.", malformed);
    }
  }

  /**
   * O formato que cada evento promete, conferido antes de entregar o corpo como aquele evento: o
   * desserializador aceita campo obrigatório ausente, então um corpo assinado que não cumpre a
   * promessa é recusado aqui.
   */
  private static boolean keepsPromise(JsonNode tree) {
    if (!keepsEnvelope(tree)) return false;
    String event = tree.path("event").textValue();
    JsonNode data = tree.path("data");
    // The revocation carries no status: the proposal's goes in the envelope's summary.
    if (event.equals("proposal.kyc_revoked")) return keepsReasons(data.path("reasons"));
    if (!data.path("status").isTextual()) return false;
    if (event.equals(FACE_UPDATED)) return isNullableText(data.path("rejection_reason"));
    if (event.equals("proposal.waiting_data"))
      return keepsReasons(data.path("reasons")) && allTextual(data.path("steps"));
    if (event.equals("account_opening.delivered")) {
      JsonNode account = data.path("account");
      JsonNode reference = data.path("bankReference");
      JsonNode accountId = account.path("providerAccountId");
      return reference.isTextual()
          && !reference.textValue().isEmpty()
          && accountId.isTextual()
          && !accountId.textValue().isEmpty()
          && account.path("branch").isTextual()
          && account.path("accountNumber").isTextual()
          && keepsHolder(data.path("holder"));
    }
    return true;
  }

  /** The face authentication as its read answers it. */
  private static boolean keepsFaceAuthentication(JsonNode face) {
    JsonNode finishedAt = face.path("finished_at");
    return face.path("id").isTextual()
        && face.path("external_id").isTextual()
        && face.path("status").isTextual()
        && isNullableText(face.path("tax_id"))
        && isNullableText(face.path("rejection_reason"))
        && (finishedAt.isNull() || finishedAt.isTextual());
  }

  private static boolean keepsHolder(JsonNode holder) {
    if (!holder.isObject()) return false;
    JsonNode verifiedAt = holder.path("emailVerifiedAt");
    return isNullableText(holder.path("name"))
        && isNullableText(holder.path("email"))
        && (verifiedAt.isNull() || verifiedAt.isTextual());
  }

  private static boolean isNullableText(JsonNode field) {
    return field.isNull() || (field.isTextual() && !field.textValue().isEmpty());
  }

  /** Every reason carries its code in text and its description, text or null. */
  private static boolean keepsReasons(JsonNode reasons) {
    if (!reasons.isArray()) return false;
    for (JsonNode reason : reasons) {
      JsonNode description = reason.path("description");
      if (!reason.path("code").isTextual() || !(description.isTextual() || description.isNull()))
        return false;
    }
    return true;
  }

  private static boolean allTextual(JsonNode list) {
    if (!list.isArray()) return false;
    for (JsonNode item : list) if (!item.isTextual()) return false;
    return true;
  }

  /**
   * What every event promises, known or not: the face authentication has no proposal behind it,
   * every other event has.
   */
  private static boolean keepsEnvelope(JsonNode tree) {
    return tree != null
        && tree.isObject()
        && tree.path("event").isTextual()
        && tree.path("id").isTextual()
        && tree.path("occurredAt").isTextual()
        && tree.path("attempt").isInt()
        && (FACE_UPDATED.equals(tree.path("event").textValue())
            ? keepsFaceAuthentication(tree.path("face_authentication"))
            : tree.path("proposal").path("id").isTextual())
        && tree.path("data").isObject();
  }

  private static UnknownCallback unknownOf(JsonNode tree) {
    String occurredAt = tree.path("occurredAt").textValue();
    // The generated models parse the date and time of a known event; the unknown one is held to
    // the contract's format too (RFC 3339) and still handed over as it came.
    OffsetDateTime.parse(occurredAt);
    return new UnknownCallback(
        tree.path("id").textValue(),
        tree.path("event").textValue(),
        occurredAt,
        tree.path("attempt").intValue(),
        JSON.convertValue(tree.path("proposal"), MAP),
        JSON.convertValue(tree.path("data"), MAP));
  }

  /**
   * The generated union refuses any instance outside its events, so the unknown one rides in this
   * subclass and still comes out of {@link CallbackEnvelope#getActualInstance()}.
   */
  private static final class UnknownEnvelope extends CallbackEnvelope {
    private final UnknownCallback unknown;

    UnknownEnvelope(UnknownCallback unknown) {
      this.unknown = unknown;
    }

    @Override
    public Object getActualInstance() {
      return unknown;
    }
  }

  private static String header(Map<String, List<String>> headers, String name) {
    for (Map.Entry<String, List<String>> entry : headers.entrySet()) {
      if (entry.getKey() != null
          && entry.getKey().equalsIgnoreCase(name)
          && !entry.getValue().isEmpty()) {
        return entry.getValue().get(0);
      }
    }
    return null;
  }

  private static AccountOpeningException refusal(String message, Throwable cause) {
    return AccountOpeningException.of(AccountOpeningException.Kind.INVALID_REQUEST, message, cause);
  }
}
