package br.com.payzu.onboarding.web

import android.net.Uri
import android.webkit.WebChromeClient

/**
 * Abre o seletor de arquivo que a etapa de documentos pede (`<input type="file">`) e responde com os arquivos
 * escolhidos, ou nulo quando a pessoa desistiu. O Compose liga um sozinho; numa Activity, use
 * `FileChooserParams.createIntent()` com `startActivityForResult` e `FileChooserParams.parseResult`.
 */
public fun interface FileChooserLauncher {
  public fun launch(
    params: WebChromeClient.FileChooserParams,
    onResult: (Array<Uri>?) -> Unit,
  )
}
