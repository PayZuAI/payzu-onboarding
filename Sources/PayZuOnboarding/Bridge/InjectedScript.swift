/// O script que o app injeta no quadro principal antes da página: o nonce e a função por onde a página entrega
/// cada mensagem (`window.webkit.messageHandlers.<handler>.postMessage`).
public enum InjectedScript {
  public static let handlerName = "payzuOnboarding"

  public static func source(nonce: Nonce, handlerName: String = InjectedScript.handlerName) -> String {
    let post = "post:function(m){window.webkit.messageHandlers.\(handlerName).postMessage(String(m));}"
    let value = "Object.freeze({nonce:\"\(nonce.value)\",\(post)})"
    return "Object.defineProperty(window,\"__payzuAccountOpening\",{value:\(value),writable:false,configurable:false});"
  }
}
