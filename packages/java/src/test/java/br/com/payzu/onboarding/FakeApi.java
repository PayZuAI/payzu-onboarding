package br.com.payzu.onboarding;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Function;

/** A API de mentira: responde pela função dada e guarda cada chamada. */
final class FakeApi implements AutoCloseable {
  static final ObjectMapper JSON = new ObjectMapper();

  static final class Call {
    final String method;
    final String path;
    final Map<String, List<String>> headers;
    final Map<String, Object> body;

    Call(String method, String path, Map<String, List<String>> headers, Map<String, Object> body) {
      this.method = method;
      this.path = path;
      this.headers = headers;
      this.body = body;
    }

    String header(String name) {
      return headers.entrySet().stream()
          .filter(entry -> entry.getKey().equalsIgnoreCase(name))
          .map(entry -> entry.getValue().get(0))
          .findFirst()
          .orElse(null);
    }
  }

  static final class Answer {
    final int status;
    final Object body;

    Answer(int status, Object body) {
      this.status = status;
      this.body = body;
    }
  }

  final List<Call> calls = new CopyOnWriteArrayList<>();
  private final HttpServer server;

  FakeApi(Function<Call, Answer> respond) throws IOException {
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/",
        exchange -> {
          byte[] raw = exchange.getRequestBody().readAllBytes();
          Map<String, Object> body =
              raw.length == 0
                  ? null
                  : JSON.readValue(raw, new TypeReference<Map<String, Object>>() {});
          Call call =
              new Call(
                  exchange.getRequestMethod(),
                  exchange.getRequestURI().toString(),
                  exchange.getRequestHeaders(),
                  body);
          calls.add(call);
          Answer answer = respond.apply(call);
          if (answer.status == 204) {
            exchange.sendResponseHeaders(answer.status, -1);
            exchange.close();
            return;
          }
          byte[] payload = JSON.writeValueAsString(answer.body).getBytes(StandardCharsets.UTF_8);
          exchange
              .getResponseHeaders()
              .add(
                  "content-type",
                  answer.status >= 400 ? "application/problem+json" : "application/json");
          exchange.sendResponseHeaders(answer.status, payload.length);
          exchange.getResponseBody().write(payload);
          exchange.close();
        });
    server.start();
  }

  String url() {
    return "http://127.0.0.1:" + server.getAddress().getPort();
  }

  @Override
  public void close() {
    server.stop(0);
  }

  static Map<String, Object> tokenAnswer(String token, int expiresIn) {
    return Map.of(
        "access_token", token,
        "issued_token_type", "urn:ietf:params:oauth:token-type:access_token",
        "token_type", "Bearer",
        "expires_in", expiresIn,
        "scope", "proposals:read");
  }

  static Map<String, Object> domain() {
    Map<String, Object> pending = new java.util.LinkedHashMap<>();
    pending.put("host", "conta.loja.exemplo");
    pending.put("status", "pending_dns");
    pending.put("problem", "cname_not_found");
    pending.put(
        "record",
        Map.of("type", "CNAME", "name", "conta.loja.exemplo", "value", "4f1c.dominios.exemplo"));
    pending.put("requested_at", "2026-12-22T14:00:00.000Z");
    pending.put("last_checked_at", null);
    Map<String, Object> domain = new java.util.LinkedHashMap<>();
    domain.put("active", null);
    domain.put("pending", pending);
    return domain;
  }

  static Map<String, Object> face() {
    Map<String, Object> face = new java.util.LinkedHashMap<>();
    face.put("id", "face_1");
    face.put("external_id", "login-1");
    face.put("status", "approved");
    face.put("tax_id", "52998224725");
    face.put("rejection_reason", null);
    face.put("finished_at", "2026-12-16T14:02:41.000Z");
    return face;
  }

  static Map<String, Object> summary() {
    Map<String, Object> summary = new java.util.LinkedHashMap<>();
    summary.put("id", "prop_1");
    summary.put("clientCode", "erp:1");
    summary.put("type", "COMPANY");
    summary.put("taxId", "12345678000195");
    summary.put("contact", "5511999990000");
    summary.put("status", "IN_ANALYSIS");
    summary.put("delivery", "LINK");
    summary.put("expiresAt", "2026-10-23T18:40:12.000Z");
    summary.put("submittedAt", "2026-10-16T18:51:03.000Z");
    summary.put("decidedAt", null);
    summary.put("version", 3);
    summary.put("createdAt", "2026-10-16T18:40:12.000Z");
    summary.put("updatedAt", "2026-10-16T18:52:41.000Z");
    return summary;
  }
}
