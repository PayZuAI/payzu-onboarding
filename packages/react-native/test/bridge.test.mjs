import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createNonce, injectedScriptOf, parseBridgeMessage } from '../dist/bridge.js';

const NONCE = 'a'.repeat(32);
const message = (event, extra = {}) =>
  JSON.stringify({ source: 'payzu-onboarding', version: 1, proposalId: 'prop_1', nonce: NONCE, ...event, ...extra });

describe('parseBridgeMessage', () => {
  it('preserva o encerramento da verificação facial sem inventar um ID de proposta', () => {
    for (const reason of ['canceled', 'completed']) {
      const closed = { type: 'closed', proposalId: null, reason };
      assert.deepEqual(parseBridgeMessage(message(closed), NONCE), closed);
    }
  });

  it('aceita só a mensagem com o nonce desta WebView', () => {
    assert.deepEqual(parseBridgeMessage(message({ type: 'submitted' }), NONCE), {
      type: 'submitted',
      proposalId: 'prop_1',
    });
    assert.equal(parseBridgeMessage(message({ type: 'submitted' }, { nonce: 'b'.repeat(32) }), NONCE), null);
    assert.equal(parseBridgeMessage(message({ type: 'submitted' }, { nonce: undefined }), NONCE), null);
    assert.equal(parseBridgeMessage(message({ type: 'submitted' }, { nonce: '' }), ''), null);
    assert.equal(parseBridgeMessage(message({ type: 'external-link', url: 'javascript:alert(1)' }), NONCE), null);
    assert.deepEqual(
      parseBridgeMessage(message({ type: 'external-link', url: 'https://exemplo.com.br/termos' }), NONCE),
      { type: 'external-link', proposalId: 'prop_1', url: 'https://exemplo.com.br/termos' },
    );
  });

  it('ignora envelope, versão ou tipo que não é da jornada', () => {
    assert.equal(parseBridgeMessage(message({ type: 'submitted' }, { source: 'outro' }), NONCE), null);
    assert.equal(parseBridgeMessage(message({ type: 'submitted' }, { version: 2 }), NONCE), null);
    assert.equal(parseBridgeMessage(message({ type: 'height', value: 10 }), NONCE), null);
    assert.equal(parseBridgeMessage('não é json', NONCE), null);
    assert.equal(parseBridgeMessage('', NONCE), null);
    assert.equal(parseBridgeMessage('x'.repeat(9000), NONCE), null);
  });

  it('mantém os campos do evento e normaliza proposalId ausente', () => {
    const event = parseBridgeMessage(
      JSON.stringify({
        source: 'payzu-onboarding',
        version: 1,
        nonce: NONCE,
        type: 'error',
        code: 'journey_token_invalid',
      }),
      NONCE,
    );
    assert.deepEqual(event, { type: 'error', code: 'journey_token_invalid', proposalId: null });
  });
});

describe('createNonce e injectedScriptOf', () => {
  it('gera 32 hexadecimais diferentes a cada chamada e injeta o nonce congelado', () => {
    const first = createNonce();
    const second = createNonce();
    assert.match(first, /^[0-9a-f]{32}$/);
    assert.notEqual(first, second);
    const script = injectedScriptOf(first);
    assert.equal(script, `window.__payzuAccountOpening=Object.freeze({nonce:"${first}"});true;`);
    const window = {};
    new Function('window', script)(window);
    assert.equal(window.__payzuAccountOpening.nonce, first);
    assert.equal(Object.isFrozen(window.__payzuAccountOpening), true);
  });
});
