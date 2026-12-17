import XCTest
@testable import PayZuOnboarding

#if canImport(JavaScriptCore)
  import JavaScriptCore
#endif

final class InjectedScriptTests: XCTestCase {
  func testDefineOGlobalCongeladoComNonceEPost() {
    let script = InjectedScript.source(nonce: Support.nonce)
    let prefix = "Object.defineProperty(window,\"__payzuAccountOpening\",{value:Object.freeze({nonce:\""
    XCTAssertTrue(script.hasPrefix(prefix))
    XCTAssertTrue(script.contains("nonce:\"\(Support.nonce.value)\""))
    XCTAssertTrue(script.contains("window.webkit.messageHandlers.payzuOnboarding.postMessage(String(m))"))
    XCTAssertTrue(script.hasSuffix("writable:false,configurable:false});"))
  }

  #if canImport(JavaScriptCore)
    func testNaPaginaOPostChegaAoHandlerEOGlobalNaoMuda() throws {
      let context = try XCTUnwrap(JSContext())
      let handler = "{postMessage:function(m){received.push(m)}}"
      context.evaluateScript("var received=[]; var window={webkit:{messageHandlers:{payzuOnboarding:\(handler)}}};")
      context.evaluateScript(InjectedScript.source(nonce: Support.nonce))
      context.evaluateScript("window.__payzuAccountOpening.post(JSON.stringify({type:'ready'}));")
      XCTAssertEqual(context.evaluateScript("received[0]").toString(), #"{"type":"ready"}"#)
      XCTAssertEqual(context.evaluateScript("window.__payzuAccountOpening.nonce").toString(), Support.nonce.value)
      XCTAssertTrue(context.evaluateScript("Object.isFrozen(window.__payzuAccountOpening)").toBool())
      context.evaluateScript("try { window.__payzuAccountOpening = {}; } catch (e) {}")
      XCTAssertEqual(context.evaluateScript("window.__payzuAccountOpening.nonce").toString(), Support.nonce.value)
    }
  #endif
}
