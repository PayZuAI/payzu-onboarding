package br.com.payzu.onboarding;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.auth.oauth2.IdTokenCredentials;
import com.google.auth.oauth2.IdTokenProvider;
import java.io.IOException;
import java.util.function.Supplier;

/**
 * O ID token da conta de serviço do processo, pela biblioteca oficial do Google (carregada só
 * quando usada). As credenciais são descobertas uma vez; cada pedido só renova o token.
 */
final class GoogleIdTokens implements Supplier<String> {
  private final String audience;
  private IdTokenCredentials tokens;

  private GoogleIdTokens(String audience) {
    this.audience = audience;
  }

  static Supplier<String> of(String audience) {
    return new GoogleIdTokens(audience);
  }

  @Override
  public synchronized String get() {
    try {
      IdTokenCredentials current = tokens == null ? discover() : tokens;
      tokens = current;
      current.refresh();
      return current.getIdToken().getTokenValue();
    } catch (IOException error) {
      throw AccountOpeningException.of(
          AccountOpeningException.Kind.AUTH,
          "Não foi possível obter o ID token da conta de serviço: rode com credenciais do Google.",
          error);
    } catch (NoClassDefFoundError missing) {
      throw AccountOpeningException.of(
          AccountOpeningException.Kind.AUTH,
          "Adicione com.google.auth:google-auth-library-oauth2-http para usar Auth.google().",
          missing);
    }
  }

  private IdTokenCredentials discover() throws IOException {
    GoogleCredentials credentials = GoogleCredentials.getApplicationDefault();
    if (!(credentials instanceof IdTokenProvider)) {
      throw AccountOpeningException.of(
          AccountOpeningException.Kind.AUTH, "As credenciais do Google não emitem ID token.", null);
    }
    return IdTokenCredentials.newBuilder()
        .setIdTokenProvider((IdTokenProvider) credentials)
        .setTargetAudience(audience)
        .build();
  }
}
