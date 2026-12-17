package br.com.payzu.onboarding;

/**
 * Uma proposta por exatamente um identificador: o id, o seu {@code clientCode} ou o CPF ou CNPJ do
 * titular, com ou sem pontuação (a proposta mais recente do documento).
 *
 * <pre>{@code
 * api.proposals().get(ProposalLookup.byTaxId("12345678000195"));
 * }</pre>
 */
public final class ProposalLookup {
  static final String ONE_IDENTIFIER = "Informe só um entre id, clientCode e taxId.";

  private final String id;
  private final String clientCode;
  private final String taxId;

  private ProposalLookup(String id, String clientCode, String taxId) {
    this.id = id;
    this.clientCode = clientCode;
    this.taxId = taxId;
  }

  public static ProposalLookup byId(String id) {
    return new ProposalLookup(required(id), null, null);
  }

  public static ProposalLookup byClientCode(String clientCode) {
    return new ProposalLookup(null, required(clientCode), null);
  }

  public static ProposalLookup byTaxId(String taxId) {
    return new ProposalLookup(null, null, required(taxId));
  }

  String id() {
    return id;
  }

  String clientCode() {
    return clientCode;
  }

  String taxId() {
    return taxId;
  }

  static AccountOpeningException missing() {
    return AccountOpeningException.of(
        AccountOpeningException.Kind.INVALID_REQUEST, ONE_IDENTIFIER, null);
  }

  private static String required(String value) {
    if (value == null || value.trim().isEmpty()) throw missing();
    return value;
  }
}
