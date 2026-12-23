import XCTest
@testable import PayZuOnboarding

final class EmbedURLTests: XCTestCase {
  func testAceitaSoEmbedUrlDeApp() throws {
    let embed = try EmbedURL(Support.embed)
    XCTAssertEqual(embed.origin, "https://abertura.example")
    XCTAssertNil(embed.returnURL)
    for bad in [
      "https://abertura.example/tok_1?h=app&s=x",
      "https://abertura.example/embed/tok_1?o=https%3A%2F%2Fpagina.example&s=x",
      "https://abertura.example/embed/tok_1?h=app",
      "http://abertura.example/embed/tok_1?h=app&s=x",
      "ftp://abertura.example/embed/tok_1?h=app&s=x",
      "https://abertura.example/embed/?h=app&s=x",
      "https://abertura.example/embed/tok/extra?h=app&s=x",
      "https://abertura.example/embed/tok%2Fextra?h=app&s=x",
      "https://abertura.example/embed/%2E%2E?h=app&s=x",
      "https://user:pw@abertura.example/embed/t?h=app&s=x",
      "https://abertura.example:99999/embed/t?h=app&s=x",
      "https://abertura.example/embed/t?h=app&s=x&o=",
      "https://abertura.example/embed/t?h=app&s=x&%68=app",
      "https://abertura.example/embed/t?h=app&s=x&s=y",
      "https://abertura.example/embed/t?h=app&s=x&%73=y",
      "https://abertura.example/embed/t?h=app&s=x&foo=1&foo=2",
      "https://abertura.example/embed/t?h=app&s=x&foo=1&%66oo=2",
      "https://abertura.example/embed/t?h=app&s=x&ret=intent%3A%2F%2Fvolta",
      "https://abertura.example/embed/t?h=app&s=x&ret=market%3A%2F%2Fvolta",
      "https://abertura.example/embed/t?h=app&s=x&ret=app%3Avolta%2F..%2Foutro",
      "https://abertura.example/embed/t?h=app&s=x&ret=app%3Avolta%2F%252E%252E%2Foutro",
      "https://abertura.example/embed/t?h=app&s=x&ret=app%3Avolta%2F..%255Coutro",
      "https://abertura.example/embed/t?h=app&s=",
      "https://abertura.example/embed/t?h=app&s=x&ret=app://ok&ret=app://outra",
      "https://abertura.example/embed/t?h=app&s=x&ret=",
      "https://abertura.example/embed/t?h=app&s=x&ret=relativo",
      "https://abertura.example/embed/t?h=app&s=x&ret=http%3A%2F%2Ffora.example",
      "https://abertura.example/embed/t?h=app&s=x&ret=https://user:pw@app.example",
      "https://abertura.example/embed/t?h=app&s=x&ret=javascript%3Aalert(1)",
      "https://abertura.example/embed/t?h=app&s=x&ret=about%3Ablank"
    ] {
      XCTAssertThrowsError(try EmbedURL(Support.url(bad)), bad)
    }
  }

  func testAberturaEFacialNoDominioDoClienteSemListaDeHost() throws {
    for origin in ["https://conta.loja.exemplo", "https://verificacao.cliente.com.br"] {
      let embed = try EmbedURL(Support.url("\(origin)/embed/tok_1?h=app&s=assinatura"))
      XCTAssertEqual(embed.origin, origin)
      let request = NavigationRequest(url: Support.url("\(origin)/tok_1"), isTopFrame: true)
      XCTAssertEqual(NavigationPolicy(embedURL: embed, returnURL: nil).verdict(for: request), .allow)
      XCTAssertEqual(
        FaceVerificationCancelClient.cancelURL(for: embed)?.absoluteString,
        "\(origin)/api/journey/face-authentications/tok_1/actions/cancel"
      )
    }
  }

  func testHttpSoNaApiLocal() throws {
    XCTAssertEqual(try EmbedURL(Support.url("http://localhost:3000/embed/t?h=app&s=x")).origin, "http://localhost:3000")
    XCTAssertEqual(try EmbedURL(Support.url("http://127.0.0.1/embed/t?h=app&s=x")).origin, "http://127.0.0.1")
  }

  func testLoopbackIpv6ERetornoLocal() throws {
    let url = Support.url("http://[::1]:3000/embed/t?h=app&s=x&ret=http%3A%2F%2Flocalhost%2Ffim")
    let embed = try EmbedURL(url)
    XCTAssertEqual(embed.origin, "http://[::1]:3000")
    XCTAssertEqual(embed.returnURL, URL(string: "http://localhost/fim"))
  }

  func testLeAUrlDeRetornoAssinadaEAOrigemComPorta() throws {
    let url = Support.url("https://abertura.example:8443/embed/tok?h=app&ret=payzu%3A%2F%2Fabertura%2Fvolta&s=x")
    let embed = try EmbedURL(url)
    XCTAssertEqual(embed.origin, "https://abertura.example:8443")
    XCTAssertEqual(embed.returnURL, URL(string: "payzu://abertura/volta"))
  }
}
