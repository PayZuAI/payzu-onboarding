package br.com.payzu.onboarding;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class TokenExchangeTest {
  private static final class MovableClock extends Clock {
    private final AtomicReference<Instant> now = new AtomicReference<>(Instant.EPOCH);

    void advance(Duration duration) {
      now.updateAndGet(current -> current.plus(duration));
    }

    @Override
    public Instant instant() {
      return now.get();
    }

    @Override
    public java.time.ZoneId getZone() {
      return ZoneOffset.UTC;
    }

    @Override
    public Clock withZone(java.time.ZoneId zone) {
      return this;
    }
  }

  private static TokenExchange exchangeOf(FakeApi api, Clock clock, List<String> scopes) {
    return new TokenExchange(
        () -> "id-token",
        api.url(),
        "tenant-a",
        scopes,
        HttpClient.newHttpClient(),
        Duration.ofSeconds(5),
        clock);
  }

  @Test
  void guardaOTokenERenovaUmMinutoAntesDeVencer() throws Exception {
    Iterator<String> issued = List.of("t1", "t2").iterator();
    try (FakeApi api =
        new FakeApi(call -> new FakeApi.Answer(200, FakeApi.tokenAnswer(issued.next(), 900)))) {
      MovableClock clock = new MovableClock();
      TokenExchange exchange = exchangeOf(api, clock, null);
      assertEquals("t1", exchange.get());
      clock.advance(Duration.ofSeconds(839));
      assertEquals("t1", exchange.get());
      clock.advance(Duration.ofSeconds(2));
      assertEquals("t2", exchange.get());
      assertEquals(2, api.calls.size());
    }
  }

  @Test
  void expiresInZeroOuNegativoRenovaNaProximaChamada() throws Exception {
    Iterator<Integer> lifetimes = List.of(0, -30, 900).iterator();
    Iterator<String> issued = List.of("t1", "t2", "t3").iterator();
    try (FakeApi api =
        new FakeApi(
            call ->
                new FakeApi.Answer(200, FakeApi.tokenAnswer(issued.next(), lifetimes.next())))) {
      TokenExchange exchange = exchangeOf(api, new MovableClock(), null);
      assertEquals("t1", exchange.get());
      assertEquals("t2", exchange.get());
      assertEquals("t3", exchange.get());
      assertEquals("t3", exchange.get());
      assertEquals(3, api.calls.size());
    }
  }

  @Test
  void pedidosJuntosFazemUmaTrocaSo() throws Exception {
    try (FakeApi api =
        new FakeApi(
            call -> {
              try {
                Thread.sleep(200);
              } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
              }
              return new FakeApi.Answer(200, FakeApi.tokenAnswer("api-token", 900));
            })) {
      TokenExchange exchange = exchangeOf(api, new MovableClock(), null);
      ExecutorService pool = Executors.newFixedThreadPool(5);
      List<Future<String>> tokens = new ArrayList<>();
      for (int index = 0; index < 5; index++) tokens.add(pool.submit(exchange::get));
      for (Future<String> token : tokens) assertEquals("api-token", token.get());
      pool.shutdown();
      assertEquals(1, api.calls.size());
    }
  }

  @Test
  void escoposVaoNaTroca() throws Exception {
    try (FakeApi api =
        new FakeApi(call -> new FakeApi.Answer(200, FakeApi.tokenAnswer("api-token", 900)))) {
      exchangeOf(api, new MovableClock(), List.of("proposals:read", "proposals:write")).get();
      Map<String, Object> body = api.calls.get(0).body;
      assertEquals("proposals:read proposals:write", body.get("scope"));
      assertFalse(body.containsKey("actor"));
    }
  }

  @Test
  void recusaDaTrocaViraErroDeAutenticacao() throws Exception {
    try (FakeApi api =
        new FakeApi(
            call ->
                new FakeApi.Answer(
                    400, Map.of("error", "invalid_grant", "error_description", "sem grant")))) {
      AccountOpeningException error =
          assertThrows(
              AccountOpeningException.class, () -> exchangeOf(api, new MovableClock(), null).get());
      assertEquals(AccountOpeningException.Kind.AUTH, error.getKind());
      assertEquals(400, error.getStatus());
      assertEquals("invalid_grant", error.getCode());
    }
  }
}
