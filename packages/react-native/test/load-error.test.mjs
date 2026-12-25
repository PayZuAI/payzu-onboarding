import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  crashErrorOf,
  DEFAULT_MESSAGES,
  hintOf,
  httpErrorOf,
  isCancelledNavigation,
  messagesOf,
  networkErrorOf,
  UNSUPPORTED_CRYPTO_ERROR,
} from '../dist/load-error.js';

describe('erros de carga da página', () => {
  it('status abaixo de 400 não é erro; 400 em diante é, com a URL quando veio', () => {
    assert.equal(httpErrorOf({ statusCode: 200 }), null);
    assert.equal(httpErrorOf({ statusCode: 399 }), null);
    assert.equal(httpErrorOf({}), null);
    assert.deepEqual(httpErrorOf({ statusCode: 403, url: 'https://x/embed/t' }), {
      kind: 'http',
      status: 403,
      url: 'https://x/embed/t',
    });
    assert.deepEqual(httpErrorOf({ statusCode: 500 }), { kind: 'http', status: 500, url: null });
  });

  it('erro nativo vira rede com o que o sistema disse; descrição vazia e campos ausentes viram null', () => {
    assert.deepEqual(networkErrorOf({ code: -1009, description: 'offline', url: 'https://x' }), {
      kind: 'network',
      code: -1009,
      description: 'offline',
      url: 'https://x',
    });
    assert.deepEqual(networkErrorOf({ description: '' }), {
      kind: 'network',
      code: null,
      description: null,
      url: null,
    });
  });

  it('cancelamento da própria WebView (-999 no iOS, 102 no WebKit) não conta', () => {
    assert.equal(isCancelledNavigation({ code: -999 }), true);
    assert.equal(isCancelledNavigation({ code: 102 }), true);
    assert.equal(isCancelledNavigation({ code: -1009 }), false);
    assert.equal(isCancelledNavigation({}), false);
  });

  it('cada tipo de erro tem a sua dica; o status entra no texto do HTTP', () => {
    assert.equal(
      hintOf({ kind: 'http', status: 502, url: null }, DEFAULT_MESSAGES),
      'O serviço respondeu com erro 502. Tente de novo em instantes.',
    );
    assert.equal(hintOf(crashErrorOf(true), DEFAULT_MESSAGES), DEFAULT_MESSAGES.crashHint);
    assert.equal(hintOf({ kind: 'timeout' }, DEFAULT_MESSAGES), DEFAULT_MESSAGES.networkHint);
    assert.equal(hintOf(networkErrorOf({}), messagesOf({ networkHint: 'Sem rede' })), 'Sem rede');
    assert.equal(hintOf(UNSUPPORTED_CRYPTO_ERROR, DEFAULT_MESSAGES), UNSUPPORTED_CRYPTO_ERROR.description);
    assert.deepEqual(crashErrorOf('x'), { kind: 'crash', didCrash: null });
  });
});
