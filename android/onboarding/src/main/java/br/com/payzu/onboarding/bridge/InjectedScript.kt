package br.com.payzu.onboarding.bridge

/**
 * O script que o app injeta na origem da jornada antes da página: o nonce e a função por onde a página entrega
 * cada mensagem (`window.PayZuOnboarding.postMessage`, o objeto que a WebView expõe à página).
 */
public object InjectedScript {
  public const val OBJECT_NAME: String = "PayZuOnboarding"
  public const val GLOBAL_NAME: String = "__payzuAccountOpening"

  public fun source(
    nonce: Nonce,
    objectName: String = OBJECT_NAME,
  ): String {
    val post = "post:function(m){window.$objectName.postMessage(String(m));}"
    val value = "Object.freeze({nonce:\"${nonce.value}\",$post})"
    return "Object.defineProperty(window,\"$GLOBAL_NAME\",{value:$value,writable:false,configurable:false});"
  }
}
