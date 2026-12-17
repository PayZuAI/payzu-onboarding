package br.com.payzu.onboarding.device

/** Páginas que fazem as vezes da jornada: falam pela ponte que o app injetou, como a página real. */
object Pages {
  private fun envelope(fields: String): String =
    "JSON.stringify({ source: 'payzu-onboarding', version: 1, proposalId: 'p1', nonce: bridge.nonce, $fields })"

  private fun page(script: String): String =
    """
    <!doctype html><html><body><script>
    const bridge = window.__payzuAccountOpening;
    $script
    </script></body></html>
    """.trimIndent()

  /**
   * Nonce errado (ignorado), um quadro filho com o nonce certo (ignorado: não é o quadro principal), depois o
   * `ready` e o `step` do quadro principal.
   */
  val bridge: String =
    page(
      """
      bridge.post(JSON.stringify({ source: 'payzu-onboarding', version: 1, type: 'ready', nonce: '0'.repeat(32) }));
      const child = document.createElement('iframe');
      const leaked = ${envelope("type: 'submitted'")};
      child.srcdoc = '<script>window.PayZuOnboarding.postMessage(' + JSON.stringify(leaked) + ')<\/script>';
      document.body.appendChild(child);
      child.onload = () => {
        bridge.post(${envelope("type: 'ready'")});
        bridge.post(${envelope(
        "type: 'step', step: 'DOCS', stepType: 'DOCUMENTS', position: 3, total: 6, viewport: 'full'",
      )});
      };
      """.trimIndent(),
    )

  fun navigatesTo(url: String): String =
    page(
      """
      bridge.post(${envelope("type: 'ready'")});
      setTimeout(() => { window.location.href = '$url'; }, 300);
      """.trimIndent(),
    )
}
