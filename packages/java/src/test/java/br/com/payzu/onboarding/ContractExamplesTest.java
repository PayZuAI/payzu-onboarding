package br.com.payzu.onboarding;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

import br.com.payzu.onboarding.generated.ApiClient;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class ContractExamplesTest {
  private static final ObjectMapper JSON = ApiClient.createDefaultObjectMapper();

  /** O contrato ao lado do pacote: o do serviço aqui, o openapi.json da raiz na distribuição. */
  private static Path contract() {
    return Stream.of(Path.of("../../../docs/api/openapi.sdk.json"), Path.of("../../openapi.json"))
        .filter(Files::isRegularFile)
        .findFirst()
        .orElseThrow(() -> new IllegalStateException("contrato openapi.json não encontrado"));
  }

  static Stream<Arguments> examples() throws IOException {
    List<Arguments> found = new ArrayList<>();
    for (JsonNode operations : JSON.readTree(contract().toFile()).path("paths")) {
      for (JsonNode operation : operations) {
        operation
            .path("responses")
            .fields()
            .forEachRemaining(
                response -> {
                  JsonNode content = response.getValue().path("content").path("application/json");
                  String ref = content.path("schema").path("$ref").asText("");
                  if (response.getKey().startsWith("2")
                      && !ref.isEmpty()
                      && content.path("example").isObject()) {
                    found.add(
                        Arguments.of(
                            operation.path("operationId").asText() + " " + response.getKey(),
                            ref.substring(ref.lastIndexOf('/') + 1),
                            content.path("example")));
                  }
                });
      }
    }
    return found.stream();
  }

  @Test
  void oContratoTemExemplosDeResposta() throws IOException {
    assertFalse(examples().findAny().isEmpty());
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("examples")
  void exemploDeRespostaDoContratoViraOModeloDoSdk(String name, String schema, JsonNode example)
      throws Exception {
    Class<?> type = Class.forName("br.com.payzu.onboarding.generated.model." + schema);
    assertInstanceOf(type, JSON.treeToValue(example, type));
  }
}
