package br.com.payzu.onboarding;

import static br.com.payzu.onboarding.AccountOpening.call;

import br.com.payzu.onboarding.generated.ApiClient;
import br.com.payzu.onboarding.generated.api.FaceAuthenticationsApi;
import br.com.payzu.onboarding.generated.model.CreateFaceAuthenticationRequest;
import br.com.payzu.onboarding.generated.model.FaceAuthentication;
import br.com.payzu.onboarding.generated.model.FaceAuthenticationCreated;
import br.com.payzu.onboarding.generated.model.FaceAuthenticationPage;
import java.time.OffsetDateTime;

/** Autenticação facial avulsa: um CPF conferido pela face, sem proposta. */
public final class FaceAuthenticationsResource {
  private final FaceAuthenticationsApi faces;

  FaceAuthenticationsResource(ApiClient api) {
    this.faces = new FaceAuthenticationsApi(api);
  }

  /**
   * Idempotente por {@code externalId}: com a tentativa aberta, o mesmo corpo a devolve com {@code
   * captureUrl} nova (a anterior deixa de abrir); outro corpo, ou tentativa encerrada, é recusado.
   * Abra a {@code captureUrl} na sua página ou no seu app.
   */
  public FaceAuthenticationCreated create(CreateFaceAuthenticationRequest request) {
    return call(() -> faces.createFaceAuthentication(request));
  }

  /** Filtros da listagem. */
  public static final class ListQuery {
    private String status;
    private String taxId;
    private String companyTaxId;
    private OffsetDateTime createdFrom;
    private OffsetDateTime createdTo;
    private Integer limit;
    private String cursor;

    public ListQuery status(String status) {
      this.status = status;
      return this;
    }

    public ListQuery taxId(String taxId) {
      this.taxId = taxId;
      return this;
    }

    public ListQuery companyTaxId(String companyTaxId) {
      this.companyTaxId = companyTaxId;
      return this;
    }

    public ListQuery createdFrom(OffsetDateTime createdFrom) {
      this.createdFrom = createdFrom;
      return this;
    }

    public ListQuery createdTo(OffsetDateTime createdTo) {
      this.createdTo = createdTo;
      return this;
    }

    public ListQuery limit(int limit) {
      this.limit = limit;
      return this;
    }

    public ListQuery cursor(String cursor) {
      this.cursor = cursor;
      return this;
    }
  }

  /** Todas as tentativas, mais novas primeiro. */
  public FaceAuthenticationPage list(ListQuery query) {
    ListQuery filters = query == null ? new ListQuery() : query;
    return call(
        () ->
            faces.listFaceAuthentications(
                filters.status,
                filters.taxId,
                filters.companyTaxId,
                filters.createdFrom,
                filters.createdTo,
                filters.cursor,
                filters.limit));
  }

  public FaceAuthentication get(String authenticationId) {
    return call(() -> faces.getFaceAuthentication(authenticationId));
  }
}
