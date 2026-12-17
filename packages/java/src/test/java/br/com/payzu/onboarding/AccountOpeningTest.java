package br.com.payzu.onboarding;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.payzu.onboarding.generated.api.ProposalsApi;
import br.com.payzu.onboarding.generated.model.CreateProposalRequest;
import br.com.payzu.onboarding.generated.model.EmbedSettings;
import br.com.payzu.onboarding.generated.model.IssueLinkRequest;
import br.com.payzu.onboarding.generated.model.ProposalActionRequest;
import br.com.payzu.onboarding.generated.model.ProposalCreated;
import br.com.payzu.onboarding.generated.model.ProposalDetail;
import br.com.payzu.onboarding.generated.model.ProposalEmbed;
import br.com.payzu.onboarding.generated.model.ProposalLinkIssued;
import br.com.payzu.onboarding.generated.model.ProposalPage;
import br.com.payzu.onboarding.generated.model.UpdateEmbedSettingsRequest;
import java.net.URI;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

class AccountOpeningTest {
  private static AccountOpening staticClient(FakeApi api) {
    return AccountOpening.builder()
        .baseUrl(api.url() + "/")
        .audience("tenant-a")
        .auth(Auth.staticToken("api-token"))
        .build();
  }

  @Test
  void montaRotaQueryEBearerDasLeituras() throws Exception {
    try (FakeApi api =
        new FakeApi(
            call -> {
              if (call.path.startsWith("/v1/proposals?"))
                return new FakeApi.Answer(
                    200, Map.of("items", List.of(FakeApi.summary()), "nextCursor", "c2"));
              if (call.path.startsWith("/v1/proposals/lookup"))
                return new FakeApi.Answer(200, FakeApi.summary());
              return new FakeApi.Answer(200, Map.of("proposalId", "prop_1", "files", List.of()));
            })) {
      AccountOpening client = staticClient(api);
      ProposalDetail found = client.proposals().get(ProposalLookup.byId("prop/1"));
      client.proposals().get(ProposalLookup.byClientCode("hub:1"));
      ProposalDetail latest = client.proposals().get(ProposalLookup.byTaxId("123.456.789-09"));
      ProposalPage page =
          client
              .proposals()
              .list(
                  new ProposalsResource.ListQuery()
                      .status(List.of("IN_ANALYSIS", "WAITING_DATA"))
                      .limit(10)
                      .cursor("c1"));
      client.proposals().files("prop_1");
      assertEquals("prop_1", found.getId());
      assertEquals("prop_1", latest.getId());
      assertEquals(Map.of("taxId", "123.456.789-09"), api.calls.get(2).body);
      assertEquals("application/json", api.calls.get(2).header("Content-Type"));
      assertEquals("prop_1", page.getItems().get(0).getId());
      assertEquals(
          List.of(
              "GET /v1/proposals/lookup?id=prop%2F1",
              "GET /v1/proposals/lookup?clientCode=hub%3A1",
              "POST /v1/proposals/lookup",
              "GET /v1/proposals?limit=10&cursor=c1&status=IN_ANALYSIS&status=WAITING_DATA",
              "GET /v1/proposals/prop_1/files"),
          api.calls.stream()
              .map(call -> call.method + " " + call.path)
              .collect(java.util.stream.Collectors.toList()));
      for (FakeApi.Call call : api.calls)
        assertEquals("Bearer api-token", call.header("Authorization"));
      assertTrue(api.calls.get(0).header("User-Agent").startsWith("payzu-onboarding-java/"));
    }
  }

  @Test
  void documentoSemPropostaNaoDisparaOutraConsulta() throws Exception {
    try (FakeApi api =
        new FakeApi(
            call -> new FakeApi.Answer(404, Map.of("code", "proposal_not_found", "status", 404)))) {
      AccountOpening client = staticClient(api);
      AccountOpeningException error =
          assertThrows(
              AccountOpeningException.class,
              () -> client.proposals().get(ProposalLookup.byTaxId("52998224725")));
      assertEquals(404, error.getStatus());
      assertEquals("proposal_not_found", error.getCode());
      assertEquals(1, api.calls.size());
      assertEquals("POST", api.calls.get(0).method);
      assertEquals("/v1/proposals/lookup", api.calls.get(0).path);
      assertEquals(Map.of("taxId", "52998224725"), api.calls.get(0).body);
    }
  }

  @Test
  void consultaSemIdentificadorNemChegaAApi() throws Exception {
    try (FakeApi api = new FakeApi(call -> new FakeApi.Answer(200, FakeApi.summary()))) {
      AccountOpening client = staticClient(api);
      List<Executable> refused =
          List.of(
              () -> client.proposals().get(ProposalLookup.byId(null)),
              () -> client.proposals().get(ProposalLookup.byClientCode("")),
              () -> client.proposals().get(ProposalLookup.byTaxId("  ")),
              () -> client.proposals().get(null));
      for (Executable lookup : refused) {
        AccountOpeningException error = assertThrows(AccountOpeningException.class, lookup);
        assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
        assertEquals("Informe só um entre id, clientCode e taxId.", error.getMessage());
      }
      assertTrue(api.calls.isEmpty());
      assertTrue(
          Arrays.stream(ProposalsResource.class.getMethods())
              .noneMatch(method -> method.getName().equals("search")));
    }
  }

  @Test
  void jornadaEmbutidaCadastroCriacaoELinkNovo() throws Exception {
    String embedUrl = "https://p/embed/t?o=https%3A%2F%2Ferp.exemplo.com.br&s=y";
    Map<String, Object> settings =
        Map.of(
            "allowedOrigins", List.of("https://erp.exemplo.com.br"),
            "returnUrls", List.of("meuapp://abertura"));
    Map<String, Object> embedded = new LinkedHashMap<>(FakeApi.summary());
    embedded.put("delivery", "EMBEDDED");
    embedded.put("journeyUrl", null);
    embedded.put("embedUrl", embedUrl);
    try (FakeApi api =
        new FakeApi(
            call ->
                new FakeApi.Answer(
                    200, call.path.equals("/v1/settings/embed") ? settings : embedded))) {
      AccountOpening client = staticClient(api);
      EmbedSettings saved =
          client
              .settings()
              .updateEmbed(
                  new UpdateEmbedSettingsRequest()
                      .allowedOrigins(List.of("https://erp.exemplo.com.br"))
                      .returnUrls(List.of("meuapp://abertura")));
      client.settings().embed();
      ProposalCreated created =
          client
              .proposals()
              .create(
                  new CreateProposalRequest()
                      .clientCode("erp:2")
                      .type(CreateProposalRequest.TypeEnum.COMPANY)
                      .taxId("12345678000195")
                      .embed(new ProposalEmbed().origin("https://erp.exemplo.com.br")));
      ProposalLinkIssued moved =
          client
              .proposals()
              .issueLink(
                  "prop_1",
                  new IssueLinkRequest()
                      .embed(
                          new ProposalEmbed()
                              .host(ProposalEmbed.HostEnum.APP)
                              .returnUrl("meuapp://abertura")));
      assertEquals(List.of("https://erp.exemplo.com.br"), saved.getAllowedOrigins());
      assertEquals(ProposalCreated.DeliveryEnum.EMBEDDED, created.getDelivery());
      assertEquals(null, created.getJourneyUrl());
      assertEquals(URI.create(embedUrl), created.getEmbedUrl());
      assertEquals(URI.create(embedUrl), moved.getEmbedUrl());
      assertEquals(
          List.of(
              "PUT /v1/settings/embed",
              "GET /v1/settings/embed",
              "POST /v1/proposals",
              "POST /v1/proposals/prop_1/actions/issue-link"),
          api.calls.stream()
              .map(call -> call.method + " " + call.path)
              .collect(java.util.stream.Collectors.toList()));
      assertEquals(
          Map.of("origin", "https://erp.exemplo.com.br"), api.calls.get(2).body.get("embed"));
      assertTrue(!api.calls.get(2).body.containsKey("journey"));
      assertEquals(
          Map.of("host", "app", "returnUrl", "meuapp://abertura"),
          api.calls.get(3).body.get("embed"));
    }
  }

  @Test
  void listagemSemFiltrosNaoLevaQuery() throws Exception {
    try (FakeApi api = new FakeApi(call -> new FakeApi.Answer(200, Map.of("items", List.of())))) {
      staticClient(api).proposals().list(null);
      assertEquals("/v1/proposals", api.calls.get(0).path);
    }
  }

  @Test
  void problemDetailsViraErroComCodigo() throws Exception {
    try (FakeApi api =
        new FakeApi(
            call ->
                new FakeApi.Answer(
                    410,
                    Map.of(
                        "type", "about:blank",
                        "title", "proposal_expired",
                        "status", 410,
                        "code", "proposal_expired",
                        "detail", "O prazo da proposta venceu.",
                        "requestId", "req_1")))) {
      AccountOpeningException error =
          assertThrows(
              AccountOpeningException.class,
              () -> staticClient(api).proposals().issueLink("prop_1", null));
      assertEquals(AccountOpeningException.Kind.API, error.getKind());
      assertEquals(410, error.getStatus());
      assertEquals("proposal_expired", error.getCode());
      assertEquals("req_1", error.getRequestId());
      assertEquals("O prazo da proposta venceu.", error.getMessage());
    }
  }

  @Test
  void apiForaDoArEErroDeRede() {
    AccountOpening client =
        AccountOpening.builder()
            .baseUrl("http://127.0.0.1:9")
            .audience("tenant-a")
            .auth(Auth.staticToken("t"))
            .build();
    AccountOpeningException error =
        assertThrows(
            AccountOpeningException.class,
            () -> client.proposals().get(ProposalLookup.byId("prop_1")));
    assertEquals(AccountOpeningException.Kind.NETWORK, error.getKind());
  }

  @Test
  void opcoesObrigatorias() {
    AccountOpeningException error =
        assertThrows(
            AccountOpeningException.class,
            () ->
                AccountOpening.builder()
                    .baseUrl(" ")
                    .audience("tenant-a")
                    .auth(Auth.staticToken("t"))
                    .build());
    assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
  }

  @Test
  void credencialSoSaiPorHttpsForaDoProprioComputador() {
    for (String refused :
        List.of("http://api.exemplo.com", "ftp://api", "api.abrirconta.payzu.com.br")) {
      AccountOpeningException error =
          assertThrows(
              AccountOpeningException.class,
              () ->
                  AccountOpening.builder()
                      .baseUrl(refused)
                      .audience("tenant-a")
                      .auth(Auth.staticToken("t"))
                      .build());
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
    }
    for (String local :
        List.of("http://localhost:8090", "http://127.0.0.1:8090", "http://[::1]:8090")) {
      AccountOpening.builder()
          .baseUrl(local)
          .audience("tenant-a")
          .auth(Auth.staticToken("t"))
          .build();
    }
  }

  @Test
  void urlTrocadaDepoisDaConstrucaoTambemNaoLevaCredencialSemTls() throws Exception {
    try (FakeApi api = new FakeApi(call -> new FakeApi.Answer(200, Map.of("items", List.of())))) {
      AccountOpening client = staticClient(api);
      client.api().updateBaseUri("http://api.exemplo.com");
      AccountOpeningException error =
          assertThrows(
              AccountOpeningException.class,
              () -> new ProposalsApi(client.api()).getProposal("prop_1", null, null));
      assertEquals(AccountOpeningException.Kind.INVALID_REQUEST, error.getKind());
      assertTrue(api.calls.isEmpty());
    }
  }

  @Test
  void idTokenETrocadoAntesDaPrimeiraChamada() throws Exception {
    try (FakeApi api =
        new FakeApi(
            call ->
                call.path.equals("/oauth/token")
                    ? new FakeApi.Answer(200, FakeApi.tokenAnswer("api-token", 900))
                    : new FakeApi.Answer(200, FakeApi.summary()))) {
      AccountOpening client =
          AccountOpening.builder()
              .baseUrl(api.url())
              .audience("tenant-a")
              .auth(Auth.idToken("google-id-token"))
              .build();
      client.proposals().cancel("prop_1", new ProposalActionRequest().expectedVersion(3));
      assertEquals("google-id-token", api.calls.get(0).body.get("subject_token"));
      assertEquals("tenant-a", api.calls.get(0).body.get("audience"));
      assertEquals("/v1/proposals/prop_1/actions/cancel", api.calls.get(1).path);
      assertEquals("Bearer api-token", api.calls.get(1).header("Authorization"));
      assertEquals(3, api.calls.get(1).body.get("expectedVersion"));
    }
  }
}
