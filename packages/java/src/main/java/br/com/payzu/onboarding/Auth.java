package br.com.payzu.onboarding;

import java.util.Objects;
import java.util.function.Supplier;

/**
 * Como o cliente prova quem é. {@link #google()} usa a conta de serviço do processo (precisa de
 * {@code com.google.auth:google-auth-library-oauth2-http} no classpath); {@link #idToken} troca um
 * ID token Google obtido de outro jeito; {@link #staticToken} usa um token da própria API como
 * está.
 */
public abstract class Auth {
  private Auth() {}

  public static Auth google() {
    return new Google(null);
  }

  public static Auth google(String audience) {
    return new Google(audience);
  }

  public static Auth idToken(Supplier<String> source) {
    return new IdToken(Objects.requireNonNull(source, "source"));
  }

  public static Auth idToken(String token) {
    return idToken(() -> token);
  }

  public static Auth staticToken(Supplier<String> source) {
    return new StaticToken(Objects.requireNonNull(source, "source"));
  }

  public static Auth staticToken(String token) {
    return staticToken(() -> token);
  }

  static final class Google extends Auth {
    final String audience;

    Google(String audience) {
      this.audience = audience;
    }
  }

  static final class IdToken extends Auth {
    final Supplier<String> source;

    IdToken(Supplier<String> source) {
      this.source = source;
    }
  }

  static final class StaticToken extends Auth {
    final Supplier<String> source;

    StaticToken(Supplier<String> source) {
      this.source = source;
    }
  }
}
