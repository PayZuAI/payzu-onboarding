/// O que a página diz ao voltar ao app ("Voltar ao app"). É dica: o app relê a proposta pelo próprio backend.
public struct ReturnHint: Hashable, Sendable {
  public let proposalId: String?
  public let status: String?

  public init(proposalId: String?, status: String?) {
    self.proposalId = proposalId
    self.status = status
  }
}
