import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { webViewPropsOf } from '../dist/webview-props.js';

const URL_APP = 'https://abrirconta.exemplo.com.br/embed/tok?h=app&s=x';
const NONCE = 'c'.repeat(32);

describe('webViewPropsOf', () => {
  it('recusa rota sem token, assinatura duplicada ou link com dois destinos', () => {
    for (const url of [
      URL_APP.replace('tok', ''),
      URL_APP.replace('tok', 'tok/outra'),
      `${URL_APP}&o=https%3A%2F%2Fapp.exemplo.com.br`,
      `${URL_APP}&s=y`,
      `${URL_APP}&h=app`,
    ]) {
      assert.throws(() => webViewPropsOf({ url, openExternal: () => undefined }), /não é de app/);
    }
  });

  it('abre a jornada em qualquer domínio do cliente, sem lista de host', () => {
    for (const host of ['conta.loja.exemplo', 'verificacao.cliente.com.br', 'abrirconta.exemplo.com.br:8443']) {
      const url = `https://${host}/embed/tok?h=app&s=x`;
      const props = webViewPropsOf({ url, openExternal: () => assert.fail('saiu da WebView') });
      assert.deepEqual(props.source, { uri: url });
      assert.equal(props.onShouldStartLoadWithRequest({ url: `https://${host}/tok`, isTopFrame: true }), true);
    }
  });

  it('recusa embedUrl de página ou sem assinatura', () => {
    assert.throws(
      () =>
        webViewPropsOf({
          url: 'https://abrirconta.exemplo.com.br/embed/tok?o=https%3A%2F%2Fhub&s=x',
          openExternal: () => undefined,
        }),
      /não é de app/,
    );
    assert.throws(
      () => webViewPropsOf({ url: 'https://abrirconta.exemplo.com.br/tok', openExternal: () => undefined }),
      /não é de app/,
    );
  });

  it('recusa retornos inválidos antes de abrir a jornada', () => {
    for (const ret of [
      '',
      'sem esquema',
      'http://app.exemplo.com.br',
      'https://usuario@app.exemplo.com.br',
      'about:blank',
    ]) {
      const url = `${URL_APP}&ret=${encodeURIComponent(ret)}`;
      assert.throws(() => webViewPropsOf({ url, openExternal: () => undefined }), /embed.returnUrl/);
    }
  });

  it('exige HTTPS, salvo a API local de desenvolvimento', () => {
    assert.throws(
      () =>
        webViewPropsOf({ url: 'http://abrirconta.exemplo.com.br/embed/tok?h=app&s=x', openExternal: () => undefined }),
      /HTTPS/,
    );
    for (const url of ['http://localhost:3000/embed/tok?h=app&s=x', 'http://127.0.0.1/embed/tok?h=app&s=x']) {
      assert.deepEqual(webViewPropsOf({ url, openExternal: () => undefined }).source, { uri: url });
    }
  });

  it('liga o que a captura precisa e injeta o nonce só no quadro principal', () => {
    const props = webViewPropsOf({ url: URL_APP, nonce: NONCE, openExternal: () => undefined });
    assert.deepEqual(props.source, { uri: URL_APP });
    assert.equal(props.allowsInlineMediaPlayback, true);
    assert.equal(props.mediaPlaybackRequiresUserAction, false);
    assert.equal(props.mediaCapturePermissionGrantType, 'grantIfSameHostElsePrompt');
    assert.equal(props.domStorageEnabled, true);
    assert.equal(props.setSupportMultipleWindows, false);
    assert.equal(props.injectedJavaScriptBeforeContentLoadedForMainFrameOnly, true);
    assert.match(props.injectedJavaScriptBeforeContentLoaded, new RegExp(NONCE));
    assert.deepEqual(props.originWhitelist, ['*']);
    assert.equal(props.allowFileAccess, false);
    assert.equal(props.sharedCookiesEnabled, false);
    assert.equal('thirdPartyCookiesEnabled' in props, false);
  });

  it('entrega ao app só a mensagem com o nonce', () => {
    const events = [];
    const props = webViewPropsOf({
      url: URL_APP,
      nonce: NONCE,
      onEvent: (event) => events.push(event),
      openExternal: () => undefined,
    });
    const send = (data) => props.onMessage({ nativeEvent: { data } });
    send(JSON.stringify({ source: 'payzu-onboarding', version: 1, nonce: NONCE, proposalId: 'p', type: 'ready' }));
    send(
      JSON.stringify({ source: 'payzu-onboarding', version: 1, nonce: 'forjado', proposalId: 'p', type: 'submitted' }),
    );
    send('lixo');
    assert.deepEqual(events, [{ type: 'ready', proposalId: 'p' }]);
  });

  it('abre fora o que sai da jornada, mantém os quadros internos e intercepta a volta ao app', () => {
    const opened = [];
    const returned = [];
    const props = webViewPropsOf({
      url: 'https://abrirconta.exemplo.com.br/embed/tok?h=app&ret=https%3A%2F%2Fapp.exemplo.com.br%2Fvolta&s=x',
      nonce: NONCE,
      openExternal: (url) => opened.push(url),
      onReturn: (hint) => returned.push(hint),
    });
    assert.equal(
      props.onShouldStartLoadWithRequest({
        url: 'https://abrirconta.exemplo.com.br/embed/tok?h=app&s=x',
        isTopFrame: true,
      }),
      true,
    );
    assert.equal(props.onShouldStartLoadWithRequest({ url: 'https://captura.exemplo.net/x', isTopFrame: false }), true);
    assert.equal(props.onShouldStartLoadWithRequest({ url: 'https://exemplo.com.br/termos', isTopFrame: true }), false);
    assert.equal(
      props.onShouldStartLoadWithRequest({
        url: 'https://app.exemplo.com.br/volta?proposalId=p1&status=SUBMITTED',
        isTopFrame: true,
      }),
      false,
    );
    assert.deepEqual(opened, ['https://exemplo.com.br/termos']);
    assert.deepEqual(returned, [{ proposalId: 'p1', status: 'SUBMITTED' }]);
  });
});
