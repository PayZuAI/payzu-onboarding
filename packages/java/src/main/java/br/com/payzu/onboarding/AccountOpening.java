package br.com.payzu.onboarding;

import br.com.payzu.onboarding.generated.ApiClient;
import br.com.payzu.onboarding.generated.ApiException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Objects;
import java.util.function.Supplier;

/**
 * O cliente da API de abertura de conta. Crie um por processo; os recursos dividem o mesmo token.
 *
 * <pre>{@code
 * AccountOpening api = AccountOpening.builder()
 *     .baseUrl("https://api.abrirconta.payzu.com.br")
 *     .audience("seu-tenant")
 *     .auth(Auth.google())
 *     .build();
 * }</pre>
 */
public final class AccountOpening {
  private final ProposalsResource proposals;
  private final FaceAuthenticationsResource faceAuthentications;
  private final SettingsResource settings;
  private final ApiClient api;
  private final Supplier<String> token;

  private AccountOpening(Builder builder) {
    String baseUrl = ensureSecureUrl(required(builder.baseUrl, "baseUrl").replaceAll("/+$", ""));
    String audience = required(builder.audience, "audience");
    if (builder.auth == null) {
      throw AccountOpeningException.of(
          AccountOpeningException.Kind.INVALID_REQUEST, "Informe auth ao criar o cliente.", null);
    }
    HttpClient http = HttpClient.newBuilder().connectTimeout(builder.timeout).build();
    this.token = accessToken(builder, baseUrl, audience, http);
    this.api = new ApiClient();
    api.updateBaseUri(baseUrl);
    api.setReadTimeout(builder.timeout);
    api.setConnectTimeout(builder.timeout);
    // Conferido também na hora do envio: `api()` deixa trocar a URL base depois da construção.
    api.setRequestInterceptor(
        request -> {
          if (!isSecureDestination(request.build().uri())) throw insecure();
          request
              .header("Authorization", "Bearer " + token.get())
              .header("User-Agent", "payzu-onboarding-java/" + Version.CURRENT);
        });
    this.proposals = new ProposalsResource(api);
    this.faceAuthentications = new FaceAuthenticationsResource(api);
    this.settings = new SettingsResource(api);
  }

  public static Builder builder() {
    return new Builder();
  }

  public ProposalsResource proposals() {
    return proposals;
  }

  public FaceAuthenticationsResource faceAuthentications() {
    return faceAuthentications;
  }

  public SettingsResource settings() {
    return settings;
  }

  /**
   * O cliente gerado, para uma rota que os recursos não embrulham; o token já vai em cada chamada.
   */
  public ApiClient api() {
    return api;
  }

  /** O token da API em uso (renovado quando vence). */
  public String token() {
    return token.get();
  }

  private static String required(String value, String name) {
    if (value == null || value.trim().isEmpty()) {
      throw AccountOpeningException.of(
          AccountOpeningException.Kind.INVALID_REQUEST,
          "Informe " + name + " ao criar o cliente.",
          null);
    }
    return value.trim();
  }

  private static String ensureSecureUrl(String baseUrl) {
    try {
      if (isSecureDestination(new URI(baseUrl))) return baseUrl;
    } catch (URISyntaxException invalid) {
      throw AccountOpeningException.of(
          AccountOpeningException.Kind.INVALID_REQUEST, "baseUrl inválida.", invalid);
    }
    throw insecure();
  }

  /**
   * O destino pode levar o ID token e o token da API: só https, e http apenas no próprio computador
   * (testes e API local).
   */
  static boolean isSecureDestination(URI uri) {
    String host = uri.getHost();
    if (host == null) return false;
    if ("https".equals(uri.getScheme())) return true;
    return "http".equals(uri.getScheme())
        && ("localhost".equals(host) || "127.0.0.1".equals(host) || "[::1]".equals(host));
  }

  private static AccountOpeningException insecure() {
    return AccountOpeningException.of(
        AccountOpeningException.Kind.INVALID_REQUEST,
        "baseUrl precisa ser https (http só em localhost).",
        null);
  }

  private static Supplier<String> accessToken(
      Builder builder, String baseUrl, String audience, HttpClient http) {
    Auth auth = builder.auth;
    if (auth instanceof Auth.StaticToken) return ((Auth.StaticToken) auth).source;
    Supplier<String> idToken =
        auth instanceof Auth.IdToken
            ? ((Auth.IdToken) auth).source
            : GoogleIdTokens.of(
                ((Auth.Google) auth).audience == null ? baseUrl : ((Auth.Google) auth).audience);
    return new TokenExchange(
        idToken, baseUrl, audience, builder.scopes, http, builder.timeout, builder.clock);
  }

  /** O que o cliente gerado faz numa chamada. */
  @FunctionalInterface
  interface Call<T> {
    T run() throws ApiException;
  }

  /** Toda recusa vira {@link AccountOpeningException}: da API, da rede ou da troca de token. */
  static <T> T call(Call<T> call) {
    try {
      return call.run();
    } catch (ApiException error) {
      if (error.getCode() == 0) {
        throw AccountOpeningException.of(
            AccountOpeningException.Kind.NETWORK, "A chamada não chegou à API.", error);
      }
      throw AccountOpeningException.fromProblem(error.getCode(), error.getResponseBody(), error);
    }
  }

  /** As opções do cliente. */
  public static final class Builder {
    private String baseUrl;
    private String audience;
    private Auth auth;
    private List<String> scopes;
    private Duration timeout = Duration.ofSeconds(30);
    private Clock clock = Clock.systemUTC();

    private Builder() {}

    /** A URL base da API ({@code https://api.abrirconta.payzu.com.br}). */
    public Builder baseUrl(String baseUrl) {
      this.baseUrl = baseUrl;
      return this;
    }

    /** O tenant em nome de quem o cliente age. */
    public Builder audience(String audience) {
      this.audience = audience;
      return this;
    }

    public Builder auth(Auth auth) {
      this.auth = auth;
      return this;
    }

    /** Escopos pedidos na troca; sem eles, todos os escopos do grant. */
    public Builder scopes(List<String> scopes) {
      this.scopes = scopes;
      return this;
    }

    public Builder timeout(Duration timeout) {
      this.timeout = Objects.requireNonNull(timeout, "timeout");
      return this;
    }

    Builder clock(Clock clock) {
      this.clock = clock;
      return this;
    }

    public AccountOpening build() {
      return new AccountOpening(this);
    }
  }
}
