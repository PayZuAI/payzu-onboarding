package br.com.payzu.onboarding;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;

import br.com.payzu.onboarding.generated.model.CallbackAccountOpeningDelivered;
import br.com.payzu.onboarding.generated.model.CallbackEnvelope;
import br.com.payzu.onboarding.generated.model.CallbackFaceAuthenticationUpdated;
import br.com.payzu.onboarding.generated.model.CallbackProposalDecided;
import br.com.payzu.onboarding.generated.model.CallbackProposalKycRevoked;
import br.com.payzu.onboarding.generated.model.CallbackProposalWaitingData;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CallbacksTest {
  private static final String SECRET = "segredo-do-tenant";
  private static final Instant NOW = Instant.ofEpochSecond(1_760_000_000L);
  private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

  private static Map<String, Object> decided() {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("id", "cb_1");
    body.put("event", "proposal.decided");
    body.put("occurredAt", "2026-10-09T11:59:58.000Z");
    body.put("attempt", 1);
    body.put("proposal", FakeApi.summary());
    body.put("data", Map.of("status", "APPROVED"));
    return body;
  }

  private static CallbackEnvelope verify(Map<String, Object> body, long issued, String signature)
      throws Exception {
    byte[] raw = FakeApi.JSON.writeValueAsString(body).getBytes(StandardCharsets.UTF_8);
    String timestamp = Long.toString(issued);
    Map<String, List<String>> headers =
        Map.of(
            "X-Callback-Timestamp", List.of(timestamp),
            "X-Callback-Signature",
                List.of(signature != null ? signature : Callbacks.sign(SECRET, timestamp, raw)));
    return Callbacks.verify(headers, raw, SECRET, Duration.ofMinutes(5), CLOCK);
  }

  private static CallbackEnvelope verifyRaw(byte[] raw, String timestamp) {
    Map<String, List<String>> headers =
        Map.of(
            "X-Callback-Timestamp", List.of(timestamp),
            "X-Callback-Signature", List.of(Callbacks.sign(SECRET, timestamp, raw)));
    return Callbacks.verify(headers, raw, SECRET, Duration.ofMinutes(5), CLOCK);
  }

  @Test
  void aceitaAEntregaAssinadaEDevolveOEventoNoTipoDele() throws Exception {
    CallbackEnvelope envelope = verify(decided(), NOW.getEpochSecond() - 2, null);
    CallbackProposalDecided event =
        assertInstanceOf(CallbackProposalDecided.class, envelope.getActualInstance());
    assertEquals("APPROVED", event.getData().getStatus().getValue());
    assertEquals("prop_1", event.getProposal().getId());
  }

  @Test
  void aceitaOResultadoDaAutenticacaoFacialQueNaoTemProposta() throws Exception {
    long issued = NOW.getEpochSecond() - 2;
    Map<String, Object> data = new LinkedHashMap<>();
    data.put("status", "approved");
    data.put("rejection_reason", null);
    Map<String, Object> updated = decided();
    updated.put("event", "face_authentication.updated");
    updated.remove("proposal");
    updated.put("face_authentication", FakeApi.face());
    updated.put("data", data);
    CallbackFaceAuthenticationUpdated event =
        assertInstanceOf(
            CallbackFaceAuthenticationUpdated.class,
            verify(updated, issued, null).getActualInstance());
    assertEquals("login-1", event.getFaceAuthentication().getExternalId());
    assertEquals("approved", event.getData().getStatus().getValue());

    Map<String, Object> withProposal = decided();
    withProposal.put("event", "face_authentication.updated");
    withProposal.put("data", data);
    Map<String, Object> withoutReason = new LinkedHashMap<>(updated);
    withoutReason.put("data", Map.of("status", "approved"));
    for (Map<String, Object> malformed : List.of(withProposal, withoutReason)) {
      AccountOpeningException error =
          assertThrows(AccountOpeningException.class, () -> verify(malformed, issued, null));
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
    }
  }

  @Test
  void aceitaAContaAbertaERecusaASemOsDadosDaConta() throws Exception {
    long issued = NOW.getEpochSecond() - 2;
    Map<String, Object> holder = new LinkedHashMap<>();
    holder.put("name", "Maria Silva");
    holder.put("email", "maria@exemplo.com.br");
    holder.put("emailVerifiedAt", null);
    Map<String, Object> delivered = decided();
    delivered.put("event", "account_opening.delivered");
    delivered.put(
        "data",
        Map.of(
            "status",
            "DELIVERED",
            "bankReference",
            "prop_1",
            "account",
            Map.of("branch", "", "accountNumber", "", "providerAccountId", "acc_1"),
            "holder",
            holder));
    CallbackAccountOpeningDelivered event =
        assertInstanceOf(
            CallbackAccountOpeningDelivered.class,
            verify(delivered, issued, null).getActualInstance());
    assertEquals("acc_1", event.getData().getAccount().getProviderAccountId());
    assertEquals("maria@exemplo.com.br", event.getData().getHolder().getEmail());

    Map<String, Object> withoutAccount = decided();
    withoutAccount.put("event", "account_opening.delivered");
    withoutAccount.put(
        "data", Map.of("status", "DELIVERED", "bankReference", "prop_1", "account", Map.of()));
    AccountOpeningException error =
        assertThrows(AccountOpeningException.class, () -> verify(withoutAccount, issued, null));
    assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());

    Map<String, Object> withoutAccountId = decided();
    withoutAccountId.put("event", "account_opening.delivered");
    withoutAccountId.put(
        "data",
        Map.of(
            "status",
            "DELIVERED",
            "bankReference",
            "prop_1",
            "account",
            Map.of("branch", "0001", "accountNumber", "12345-6", "providerAccountId", "")));
    assertThrows(AccountOpeningException.class, () -> verify(withoutAccountId, issued, null));
  }

  @Test
  void corpoOuTimestampMalformadoERecusaTipadaENaoExcecaoCrua() throws Exception {
    String now = Long.toString(NOW.getEpochSecond());
    byte[] valid = FakeApi.JSON.writeValueAsString(decided()).getBytes(StandardCharsets.UTF_8);
    List<org.junit.jupiter.api.function.Executable> refused =
        List.of(
            () -> verifyRaw("[]".getBytes(StandardCharsets.UTF_8), now),
            () -> verifyRaw("1".getBytes(StandardCharsets.UTF_8), now),
            () -> verifyRaw("null".getBytes(StandardCharsets.UTF_8), now),
            () -> verifyRaw("{não é json".getBytes(StandardCharsets.UTF_8), now),
            () -> verifyRaw(new byte[] {(byte) 0xff, (byte) 0xfe}, now),
            () -> verifyRaw(valid, "²"),
            () -> verifyRaw(valid, Long.toString(NOW.getEpochSecond() + Long.MIN_VALUE)),
            () -> verifyRaw(valid, Long.toString(Long.MIN_VALUE)));
    for (org.junit.jupiter.api.function.Executable attempt : refused) {
      AccountOpeningException error = assertThrows(AccountOpeningException.class, attempt);
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
    }
  }

  @Test
  void segredoOuCorpoAusenteERecusaTipada() {
    byte[] raw = "{}".getBytes(StandardCharsets.UTF_8);
    Map<String, List<String>> headers = Map.of("X-Callback-Timestamp", List.of("1"));
    List<org.junit.jupiter.api.function.Executable> refused =
        List.of(
            () -> Callbacks.verify(headers, raw, null),
            () -> Callbacks.verify(headers, raw, ""),
            () -> Callbacks.verify(headers, null, SECRET),
            () -> Callbacks.verify(null, raw, SECRET));
    for (org.junit.jupiter.api.function.Executable attempt : refused) {
      AccountOpeningException error = assertThrows(AccountOpeningException.class, attempt);
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
    }
  }

  @Test
  void aceitaEventoQueEstaVersaoNaoConheceSemTipoERecusaOSemEnvelope() throws Exception {
    long now = NOW.getEpochSecond();
    Map<String, Object> renamed = decided();
    renamed.put("event", "proposal.renamed");
    renamed.put("data", Map.of("newName", "Loja"));
    UnknownCallback event =
        assertInstanceOf(UnknownCallback.class, verify(renamed, now, null).getActualInstance());
    assertEquals("proposal.renamed", event.getEvent());
    assertEquals("cb_1", event.getId());
    assertEquals(1, event.getAttempt());
    assertEquals("prop_1", event.getProposal().get("id"));
    assertEquals(Map.of("newName", "Loja"), event.getData());

    Map<String, Object> withoutProposal = decided();
    withoutProposal.put("event", "proposal.renamed");
    withoutProposal.remove("proposal");
    Map<String, Object> withoutData = decided();
    withoutData.put("event", "proposal.renamed");
    withoutData.remove("data");
    List<org.junit.jupiter.api.function.Executable> refused =
        List.of(
            () -> verify(renamed, now, "sha256=00"),
            () -> verify(renamed, now - 301, null),
            () -> verify(withoutProposal, now, null),
            () -> verify(withoutData, now, null));
    for (org.junit.jupiter.api.function.Executable attempt : refused) {
      AccountOpeningException error = assertThrows(AccountOpeningException.class, attempt);
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
    }
  }

  @Test
  void eventoDesconhecidoSoPassaComOccurredAtEmDataEHoraRfc3339() throws Exception {
    long now = NOW.getEpochSecond();
    for (String occurredAt : List.of("2026-10-09T11:59:58Z", "2026-10-09T08:59:58.123456-03:00")) {
      Map<String, Object> renamed = decided();
      renamed.put("event", "proposal.renamed");
      renamed.put("occurredAt", occurredAt);
      UnknownCallback event =
          assertInstanceOf(UnknownCallback.class, verify(renamed, now, null).getActualInstance());
      assertEquals(occurredAt, event.getOccurredAt());
    }
    for (String occurredAt :
        List.of(
            "invalido",
            "",
            "2026-10-09",
            "2026-10-09 11:59:58",
            "1760000000",
            "2026-13-45T25:61:61Z")) {
      Map<String, Object> renamed = decided();
      renamed.put("event", "proposal.renamed");
      renamed.put("occurredAt", occurredAt);
      AccountOpeningException error =
          assertThrows(AccountOpeningException.class, () -> verify(renamed, now, null), occurredAt);
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
    }
  }

  @Test
  void recusaMotivoSemCodigoOuComDescricaoForaDoTipoEEtapaQueNaoETexto() throws Exception {
    long now = NOW.getEpochSecond();
    List<Object> reasons = List.of(reason("50", null));
    assertInstanceOf(
        CallbackProposalWaitingData.class,
        verify(waitingData(reasons, List.of("DOCUMENTS")), now, null).getActualInstance());
    assertInstanceOf(
        CallbackProposalKycRevoked.class, verify(revoked(reasons), now, null).getActualInstance());
    List<Object> badReasons =
        Arrays.asList(
            null,
            "50",
            Map.of(),
            Map.of("description", "Documento ilegível"),
            reason(50, "Documento ilegível"),
            reason(null, "Documento ilegível"),
            Map.of("code", "50"),
            reason("50", 5));
    List<Map<String, Object>> malformed = new ArrayList<>();
    for (Object bad : badReasons) {
      malformed.add(waitingData(Collections.singletonList(bad), List.of("DOCUMENTS")));
      malformed.add(revoked(Collections.singletonList(bad)));
    }
    malformed.add(waitingData(List.of(), List.of(1)));
    malformed.add(waitingData(List.of(), Collections.singletonList(null)));
    for (Map<String, Object> body : malformed) {
      AccountOpeningException error =
          assertThrows(
              AccountOpeningException.class, () -> verify(body, now, null), body::toString);
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
    }
  }

  private static Map<String, Object> waitingData(List<?> reasons, List<?> steps) {
    Map<String, Object> body = decided();
    body.put("event", "proposal.waiting_data");
    body.put("data", Map.of("status", "WAITING_DATA", "reasons", reasons, "steps", steps));
    return body;
  }

  private static Map<String, Object> revoked(List<?> reasons) {
    Map<String, Object> body = decided();
    body.put("event", "proposal.kyc_revoked");
    body.put("data", Map.of("reasons", reasons));
    return body;
  }

  private static Map<String, Object> reason(Object code, Object description) {
    Map<String, Object> reason = new LinkedHashMap<>();
    reason.put("code", code);
    reason.put("description", description);
    return reason;
  }

  @Test
  void recusaAssinaturaTimestampECorpoForaDoFormato() {
    long now = NOW.getEpochSecond();
    Map<String, Object> empty = decided();
    empty.put("data", Map.of());
    List<org.junit.jupiter.api.function.Executable> refused =
        List.of(
            () -> verify(decided(), now, "sha256=00"),
            () -> verify(decided(), now - 301, null),
            () -> verify(empty, now, null));
    for (org.junit.jupiter.api.function.Executable attempt : refused) {
      AccountOpeningException error = assertThrows(AccountOpeningException.class, attempt);
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
    }
  }
}
