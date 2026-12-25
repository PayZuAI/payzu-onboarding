import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import {
  IFRAME_ALLOW,
  embedTargetOf,
  mount,
  mountFaceVerification,
  parseBridgeMessage,
  requestMotionPermission,
} from '../dist/index.js';
import { AccountOpeningFrame, FaceVerificationFrame } from '../dist/react.js';

const HOST = 'https://hub.exemplo.com.br';
const PAGE = 'https://abrirconta.exemplo.com.br';
const url = `${PAGE}/embed/tok_123?o=${encodeURIComponent(HOST)}&s=abc`;

let dom;
beforeEach(() => {
  dom = new JSDOM('<main id="box"></main>', { url: `${HOST}/contas/nova` });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.MessageEvent = dom.window.MessageEvent;
});
afterEach(() => {
  dom.window.close();
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.MessageEvent;
});

const envelope = (event) => ({ source: 'payzu-onboarding', version: 1, proposalId: 'prop_1', ...event });
const deliver = (iframe, data, origin = PAGE, source = iframe.contentWindow) =>
  dom.window.dispatchEvent(new dom.window.MessageEvent('message', { data, origin, source }));

describe('mount', () => {
  it('avisa (fora de produção) quando o contêiner não tem altura, e cala com quiet', () => {
    const warnings = [];
    const warn = console.warn;
    console.warn = (message) => warnings.push(message);
    globalThis.requestAnimationFrame = (callback) => callback();
    try {
      mount({ container: document.getElementById('box'), url }).unmount();
      assert.equal(warnings.length, 1);
      assert.match(warnings[0], /altura 0/);
      mount({ container: document.getElementById('box'), url, quiet: true }).unmount();
      assert.equal(warnings.length, 1);
    } finally {
      console.warn = warn;
      delete globalThis.requestAnimationFrame;
    }
  });

  it('desenha o iframe com as permissões da captura e sem referrer', () => {
    const frame = mount({ container: document.getElementById('box'), url });
    assert.equal(frame.iframe.src, url);
    assert.equal(frame.iframe.getAttribute('allow'), IFRAME_ALLOW);
    assert.equal(frame.iframe.hasAttribute('allowfullscreen'), true);
    assert.equal(frame.iframe.getAttribute('referrerpolicy'), 'no-referrer');
    assert.equal(frame.iframe.title, 'Abertura de conta');
    assert.equal(document.querySelectorAll('iframe').length, 1);
    frame.unmount();
    assert.equal(document.querySelectorAll('iframe').length, 0);
  });

  it('recusa um embedUrl assinado para outra origem', () => {
    assert.throws(
      () =>
        mount({
          container: document.getElementById('box'),
          url: `${PAGE}/embed/tok?o=https%3A%2F%2Foutro.exemplo&s=x`,
        }),
      /assinado para https:\/\/outro\.exemplo/,
    );
  });

  it('recusa um embedUrl de app numa página', () => {
    assert.throws(
      () => mount({ container: document.getElementById('box'), url: `${PAGE}/embed/tok?h=app&s=x` }),
      /emitido para um app/,
    );
  });

  it('recusa o que não é embedUrl', () => {
    assert.throws(() => embedTargetOf(`${PAGE}/tok_123`), /não é um link embutido/);
    assert.throws(() => embedTargetOf('não é uma url'), /não é um link embutido/);
  });

  it('recusa link sem token, com destino ambíguo ou fora de HTTPS antes de montar o iframe', () => {
    const container = document.getElementById('box');
    for (const invalid of [
      url.replace('tok_123', ''),
      url.replace('tok_123', 'tok_123/outra'),
      url.replace('https:', 'http:'),
      `${url}&h=app`,
      `${url}&ret=app%3A%2F%2Fvolta`,
      `${url}&s=outra`,
    ]) {
      assert.throws(() => mount({ container, url: invalid }));
      assert.equal(container.childElementCount, 0);
    }
    const local = url.replace(PAGE, 'http://localhost:3000');
    assert.equal(embedTargetOf(local).pageOrigin, 'http://localhost:3000');
  });

  it('entrega só as mensagens da jornada, vindas do próprio iframe', () => {
    const events = [];
    const frame = mount({ container: document.getElementById('box'), url, onEvent: (event) => events.push(event) });
    deliver(frame.iframe, envelope({ type: 'ready' }));
    deliver(
      frame.iframe,
      envelope({ type: 'step', step: 'dados', stepType: 'PERSONAL_DATA', position: 2, total: 5, viewport: 'content' }),
    );
    deliver(frame.iframe, envelope({ type: 'ready' }), 'https://outra.origem');
    deliver(frame.iframe, envelope({ type: 'ready' }), PAGE, dom.window);
    deliver(frame.iframe, { source: 'outro-widget', type: 'ready' });
    deliver(frame.iframe, 'texto solto');
    frame.unmount();
    deliver(frame.iframe, envelope({ type: 'submitted' }));
    assert.deepEqual(
      events.map((event) => event.type),
      ['ready', 'step'],
    );
    assert.equal(events[0].proposalId, 'prop_1');
    assert.equal(events[1].total, 5);
  });
});

describe('mountFaceVerification', () => {
  it('avisa uma vez quando a página não responde em 30 s, e cala depois do primeiro evento ou de desmontar', (test) => {
    dom.window.setTimeout = (...input) => setTimeout(...input);
    dom.window.clearTimeout = (timer) => clearTimeout(timer);
    test.mock.timers.enable({ apis: ['setTimeout'] });
    const events = { silent: [], ready: [], unmounted: [] };
    const container = document.getElementById('box');
    mountFaceVerification({ container, url, verificationId: 'face_1', onEvent: (event) => events.silent.push(event) });
    const ready = mount({ container, url, onEvent: (event) => events.ready.push(event.type) });
    deliver(ready.iframe, envelope({ type: 'ready' }));
    mount({ container, url, onEvent: (event) => events.unmounted.push(event) }).unmount();
    test.mock.timers.tick(29_999);
    assert.deepEqual(events.silent, []);
    test.mock.timers.tick(60_000);
    assert.deepEqual(events, {
      silent: [{ type: 'error', code: 'page_load_timeout', verificationId: 'face_1' }],
      ready: ['ready'],
      unmounted: [],
    });
  });

  it('desenha a facial no domínio do cliente e entrega só os eventos dela, com o id da tentativa', () => {
    const page = 'https://conta.loja.exemplo';
    const link = url.replace(PAGE, page);
    const events = [];
    const frame = mountFaceVerification({
      container: document.getElementById('box'),
      url: link,
      verificationId: 'face_1',
      onEvent: (event) => events.push(event),
    });
    assert.equal(frame.iframe.src, link);
    assert.equal(frame.iframe.title, 'Verificação facial');
    assert.equal(frame.iframe.getAttribute('allow'), IFRAME_ALLOW);
    deliver(frame.iframe, envelope({ type: 'ready', proposalId: null }), page);
    deliver(frame.iframe, envelope({ type: 'submitted' }), page);
    deliver(frame.iframe, envelope({ type: 'closed', reason: 'canceled' }), PAGE);
    deliver(frame.iframe, envelope({ type: 'closed', reason: 'completed', proposalId: null }), page);
    frame.unmount();
    assert.equal(document.querySelectorAll('iframe').length, 0);
    assert.deepEqual(events, [
      { type: 'ready', verificationId: 'face_1' },
      { type: 'closed', reason: 'completed', verificationId: 'face_1' },
    ]);
  });
});

describe('domínio próprio do cliente', () => {
  it('a abertura monta em qualquer domínio, sem lista de host, e ouve só a origem do link', () => {
    for (const page of ['https://conta.loja.exemplo', 'https://verificacao.cliente.com.br']) {
      const events = [];
      const frame = mount({
        container: document.getElementById('box'),
        url: url.replace(PAGE, page),
        onEvent: (event) => events.push(event.type),
      });
      deliver(frame.iframe, envelope({ type: 'ready' }), page);
      deliver(frame.iframe, envelope({ type: 'submitted' }), PAGE);
      frame.unmount();
      assert.deepEqual(events, ['ready']);
    }
  });
});

describe('FaceVerificationFrame', () => {
  it('monta pela URL, entrega os eventos com o id e sai com o componente', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.getElementById('box');
    const root = createRoot(container);
    const events = [];
    const onEvent = (event) => events.push(event);
    try {
      await act(() => root.render(createElement(FaceVerificationFrame, { url, verificationId: 'face_1', onEvent })));
      deliver(container.querySelector('iframe'), envelope({ type: 'closed', reason: 'expired', proposalId: null }));
      assert.deepEqual(events, [{ type: 'closed', reason: 'expired', verificationId: 'face_1' }]);
      await act(() => root.render(null));
      assert.equal(container.querySelector('iframe'), null);
    } finally {
      await act(() => root.unmount());
      delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    }
  });
});

describe('AccountOpeningFrame', () => {
  it('mantém o título ao trocar a URL e restaura o padrão sem recarregar a jornada', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.getElementById('box');
    const root = createRoot(container);
    const draw = (url, title) => act(() => root.render(createElement(AccountOpeningFrame, { url, title })));
    try {
      await draw(url, 'Meu cadastro');
      const first = container.querySelector('iframe');
      const next = url.replace('tok_123', 'tok_456');
      await draw(next, 'Meu cadastro');
      const current = container.querySelector('iframe');
      assert.equal(first.isConnected, false);
      assert.equal(current.src, next);
      assert.equal(current.title, 'Meu cadastro');
      await draw(next);
      assert.equal(container.querySelector('iframe'), current);
      assert.equal(current.title, 'Abertura de conta');
    } finally {
      await act(() => root.unmount());
      delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    }
  });
});

describe('parseBridgeMessage', () => {
  it('preserva os motivos de encerramento da verificação facial sem proposta', () => {
    for (const reason of ['canceled', 'completed']) {
      const closed = { type: 'closed', proposalId: null, reason };
      assert.deepEqual(parseBridgeMessage(envelope(closed)), closed);
    }
  });

  it('tira o envelope e ignora versão ou tipo desconhecido', () => {
    assert.deepEqual(parseBridgeMessage(envelope({ type: 'closed', reason: 'expired', nonce: 'n' })), {
      type: 'closed',
      reason: 'expired',
      proposalId: 'prop_1',
    });
    assert.equal(parseBridgeMessage({ ...envelope({ type: 'ready' }), version: 2 }), null);
    assert.equal(parseBridgeMessage(envelope({ type: 'height' })), null);
    assert.equal(parseBridgeMessage(null), null);
  });

  it('funciona sem URL.canParse em embedTargetOf e eventos external-link', () => {
    const descriptor = Object.getOwnPropertyDescriptor(URL, 'canParse');
    Object.defineProperty(URL, 'canParse', { value: undefined, configurable: true, writable: true });
    try {
      assert.deepEqual(embedTargetOf(url), { pageOrigin: PAGE, hostOrigin: HOST });
      assert.throws(() => embedTargetOf('não é uma url'), /não é um link embutido/);
      assert.deepEqual(parseBridgeMessage(envelope({ type: 'external-link', url: 'https://exemplo.com.br/ajuda' })), {
        type: 'external-link',
        proposalId: 'prop_1',
        url: 'https://exemplo.com.br/ajuda',
      });
      assert.equal(parseBridgeMessage(envelope({ type: 'external-link', url: 'javascript:alert(1)' })), null);
    } finally {
      if (descriptor) Object.defineProperty(URL, 'canParse', descriptor);
    }
  });
});

describe('requestMotionPermission', () => {
  it('responde unavailable fora do iOS e o resultado do pedido quando existe', async () => {
    assert.equal(await requestMotionPermission(), 'unavailable');
    globalThis.DeviceMotionEvent = { requestPermission: async () => 'granted' };
    assert.equal(await requestMotionPermission(), 'granted');
    globalThis.DeviceMotionEvent = {
      requestPermission: async () => {
        throw new Error('gesto ausente');
      },
    };
    assert.equal(await requestMotionPermission(), 'denied');
    delete globalThis.DeviceMotionEvent;
  });
});
