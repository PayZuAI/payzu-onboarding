import XCTest
@testable import PayZuOnboarding

final class NavigationPolicyTests: XCTestCase {
  private func policy(returnURL: String? = nil) throws -> NavigationPolicy {
    NavigationPolicy(embedURL: try EmbedURL(Support.embed), returnURL: returnURL.flatMap(URL.init(string:)))
  }

  private func verdict(_ policy: NavigationPolicy, _ url: String, top: Bool? = nil) -> NavigationVerdict {
    policy.verdict(for: NavigationRequest(url: Support.url(url), isTopFrame: top))
  }

  func testAJornadaSegueNaPropriaOrigemEORestoAbreFora() throws {
    let policy = try policy()
    XCTAssertEqual(verdict(policy, "https://abertura.example/embed/tok_1/etapa"), .allow)
    XCTAssertEqual(verdict(policy, "https://ABERTURA.example/x"), .allow)
    XCTAssertEqual(verdict(policy, "https://abertura.example:444/x"), .external)
    XCTAssertEqual(verdict(policy, "https://ajuda.example/termos"), .external)
    XCTAssertEqual(verdict(policy, "payzu://qualquer"), .external)
  }

  func testQuadroInternoPassaSempre() throws {
    let policy = try policy()
    XCTAssertEqual(verdict(policy, "https://captura.example/x", top: false), .allow)
    XCTAssertEqual(verdict(policy, "https://captura.example/x", top: nil), .external)
  }

  func testAUrlDeRetornoCasaPorEsquemaHostEFronteiraDeCaminho() throws {
    let policy = try policy(returnURL: "payzu://abertura")
    XCTAssertEqual(verdict(policy, "payzu://abertura"), .returnToApp)
    XCTAssertEqual(verdict(policy, "payzu://abertura/volta?proposalId=p1&status=IN_ANALYSIS"), .returnToApp)
    XCTAssertEqual(verdict(policy, "payzu://abertura-falsa"), .external)
    XCTAssertEqual(verdict(policy, "payzux://abertura"), .external)
    XCTAssertEqual(verdict(policy, "payzu://abertura/volta", top: false), .allow)
  }

  func testRetornoHttpsComCredenciaisNaoCasa() throws {
    let policy = try policy(returnURL: "https://app.example/conta/volta")
    XCTAssertEqual(verdict(policy, "https://app.example/conta/volta/ok"), .returnToApp)
    XCTAssertEqual(verdict(policy, "https://user:pw@app.example/conta/volta"), .external)
    XCTAssertEqual(verdict(policy, "https://app.example/conta/voltar"), .external)
  }

  func testRetornoValidaOrigemPortaESeparadores() throws {
    let secure = try policy(returnURL: "https://app.example/volta")
    XCTAssertEqual(verdict(secure, "https://app.example:443/volta/ok"), .returnToApp)
    XCTAssertEqual(verdict(secure, "https://app.example:444/volta/ok"), .external)
    let noHost = try policy(returnURL: "app://:123/volta")
    XCTAssertEqual(verdict(noHost, "app://:456/volta"), .external)
    XCTAssertEqual(verdict(noHost, "app://:123/volta"), .external)
    XCTAssertEqual(verdict(try policy(returnURL: "app:///volta"), "app:///volta"), .returnToApp)
    XCTAssertEqual(verdict(secure, "https://app.example/volta%2Fok"), .external)
    XCTAssertEqual(verdict(secure, "https://app.example/volta/%2e%2e/outro"), .external)
    XCTAssertEqual(verdict(try policy(returnURL: "about:blank"), "about:blank"), .external)
    XCTAssertEqual(verdict(try policy(returnURL: "app:volta"), "app:outro"), .external)
    XCTAssertEqual(verdict(try policy(returnURL: "app:volta"), "app:volta?status=x"), .returnToApp)
  }

  func testADicaDeRetornoVemDaQuery() throws {
    let policy = try policy(returnURL: "payzu://abertura")
    let hint = policy.returnHint(of: Support.url("payzu://abertura/volta?proposalId=p1&status=IN_ANALYSIS"))
    XCTAssertEqual(hint, ReturnHint(proposalId: "p1", status: "IN_ANALYSIS"))
    XCTAssertEqual(policy.returnHint(of: Support.url("payzu://abertura")), ReturnHint(proposalId: nil, status: nil))
  }

  func testORetAssinadoNaEmbedUrlValeComoRetorno() throws {
    let url = Support.url("https://abertura.example/embed/tok?h=app&ret=payzu%3A%2F%2Fabertura&s=x")
    let policy = NavigationPolicy(embedURL: try EmbedURL(url))
    XCTAssertEqual(verdict(policy, "payzu://abertura/volta"), .returnToApp)
  }
}
