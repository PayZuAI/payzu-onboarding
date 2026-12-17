import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { navigationPolicyOf } from '../dist/navigation.js';

const EMBED =
  'https://abrirconta.exemplo.com.br/embed/tok?h=app&ret=https%3A%2F%2Fapp.exemplo.com.br%2Fconta%2Fvolta&s=x';

describe('navigationPolicyOf', () => {
  it('deixa a jornada navegar na própria origem e manda o resto para fora', () => {
    const policy = navigationPolicyOf(EMBED);
    assert.equal(policy.verdict({ url: 'https://abrirconta.exemplo.com.br/embed/tok?h=app&s=x' }), 'allow');
    assert.equal(policy.verdict({ url: 'https://abrirconta.exemplo.com.br/ajuda' }), 'allow');
    assert.equal(policy.verdict({ url: 'https://exemplo.com.br/termos' }), 'external');
    assert.equal(policy.verdict({ url: 'mailto:suporte@exemplo.com.br' }), 'external');
  });

  it('nunca barra um quadro interno da página (a captura)', () => {
    const policy = navigationPolicyOf(EMBED);
    assert.equal(policy.verdict({ url: 'https://captura.exemplo.net/sessao/1', isTopFrame: false }), 'allow');
    assert.equal(policy.verdict({ url: 'https://captura.exemplo.net/sessao/1', isTopFrame: true }), 'external');
    assert.equal(policy.verdict({ url: 'https://captura.exemplo.net/sessao/1' }), 'external');
  });

  it('com returnUrl de esquema próprio só casa o mesmo esquema e host, nunca outro app', () => {
    const embed = 'https://abrirconta.exemplo.com.br/embed/tok?h=app&ret=payzuapp%3A%2F%2Fopening&s=x';
    const policy = navigationPolicyOf(embed);
    assert.equal(policy.verdict({ url: 'payzuapp://opening?proposalId=p1&status=SUBMITTED' }), 'return');
    assert.equal(policy.verdict({ url: 'payzuapp://opening/done' }), 'return');
    assert.equal(policy.verdict({ url: 'payzuapp://opening-fake' }), 'external');
    assert.equal(policy.verdict({ url: 'otherapp://evil/x?proposalId=forjado&status=APPROVED' }), 'external');
    assert.equal(policy.verdict({ url: 'intent://scan/#Intent;scheme=zxing;end' }), 'external');
    assert.equal(policy.verdict({ url: 'https://app.exemplo.com.br/conta/volta' }), 'external');
  });

  it('reconhece a volta ao app pelo returnUrl que vem no embedUrl e lê a dica', () => {
    const policy = navigationPolicyOf(EMBED);
    assert.equal(
      policy.verdict({ url: 'https://app.exemplo.com.br/conta/volta?proposalId=prop_1&status=SUBMITTED' }),
      'return',
    );
    assert.equal(policy.verdict({ url: 'https://app.exemplo.com.br/conta/volta/ok' }), 'return');
    assert.equal(policy.verdict({ url: 'https://app.exemplo.com.br/conta/voltar' }), 'external');
    assert.equal(policy.verdict({ url: 'https://outro.exemplo.com.br/conta/volta' }), 'external');
    assert.deepEqual(policy.returnHintOf('https://app.exemplo.com.br/conta/volta?proposalId=prop_1&status=SUBMITTED'), {
      proposalId: 'prop_1',
      status: 'SUBMITTED',
    });
    assert.deepEqual(policy.returnHintOf('https://app.exemplo.com.br/conta/volta'), { proposalId: null, status: null });
    const overridden = navigationPolicyOf(EMBED, 'https://app.exemplo.com.br/outra');
    assert.equal(overridden.verdict({ url: 'https://app.exemplo.com.br/outra?status=SUBMITTED' }), 'return');
    assert.equal(overridden.verdict({ url: 'https://app.exemplo.com.br/conta/volta' }), 'external');
  });
});
