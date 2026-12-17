import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AccountOpeningError, TokenExchange } from '../dist/esm/index.js';

const BASE = 'https://api.exemplo.com.br';

const fetchStub = (answers) => {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    const answer = answers[Math.min(calls.length - 1, answers.length - 1)];
    return new Response(JSON.stringify(answer.body), {
      status: answer.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { fetch, calls };
};

describe('TokenExchange', () => {
  it('troca o ID token pelo token da API com audiência e escopos', async () => {
    const stub = fetchStub([{ body: { access_token: 'tok_1', token_type: 'Bearer', expires_in: 900 } }]);
    const exchange = new TokenExchange(() => 'id_token_1', {
      baseUrl: BASE,
      audience: 'tenant',
      scopes: ['proposals:read', 'proposals:write'],
      fetch: stub.fetch,
    });
    assert.equal(await exchange.token(), 'tok_1');
    assert.equal(stub.calls[0].url, `${BASE}/oauth/token`);
    assert.equal(stub.calls[0].init.method, 'POST');
    assert.deepEqual(stub.calls[0].body, {
      grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
      subject_token_type: 'urn:ietf:params:oauth:token-type:id_token',
      subject_token: 'id_token_1',
      audience: 'tenant',
      scope: 'proposals:read proposals:write',
    });
  });

  it('reaproveita o token até um minuto do vencimento, ou até a metade da vida quando ela é curta', async () => {
    const stub = fetchStub([
      { body: { access_token: 'tok_1', token_type: 'Bearer', expires_in: 3600 } },
      { body: { access_token: 'tok_2', token_type: 'Bearer', expires_in: 30 } },
      { body: { access_token: 'tok_3', token_type: 'Bearer', expires_in: 3600 } },
    ]);
    const clock = { now: 1_000_000 };
    const exchange = new TokenExchange(() => 'id', {
      baseUrl: BASE,
      audience: 'tenant',
      fetch: stub.fetch,
      now: () => clock.now,
    });
    assert.equal(await exchange.token(), 'tok_1');
    clock.now += 3_539_000;
    assert.equal(await exchange.token(), 'tok_1');
    assert.equal(stub.calls.length, 1);
    clock.now += 2_000;
    assert.equal(await exchange.token(), 'tok_2');
    // 30 s de vida: renova na metade, não a cada chamada.
    clock.now += 14_000;
    assert.equal(await exchange.token(), 'tok_2');
    clock.now += 2_000;
    assert.equal(await exchange.token(), 'tok_3');
    assert.equal(stub.calls.length, 3);
  });

  it('junta chamadas simultâneas numa troca só', async () => {
    const stub = fetchStub([{ body: { access_token: 'tok_1', token_type: 'Bearer', expires_in: 900 } }]);
    const exchange = new TokenExchange(() => 'id', { baseUrl: BASE, audience: 'tenant', fetch: stub.fetch });
    const tokens = await Promise.all([exchange.token(), exchange.token(), exchange.token()]);
    assert.deepEqual(tokens, ['tok_1', 'tok_1', 'tok_1']);
    assert.equal(stub.calls.length, 1);
  });

  it('recusa com erro de autenticação quando a troca falha', async () => {
    const stub = fetchStub([{ status: 400, body: { error: 'invalid_grant', error_description: 'sem grant' } }]);
    const exchange = new TokenExchange(() => 'id', { baseUrl: BASE, audience: 'tenant', fetch: stub.fetch });
    await assert.rejects(exchange.token(), (error) => {
      assert.ok(error instanceof AccountOpeningError);
      assert.equal(error.kind, 'auth');
      assert.equal(error.status, 400);
      assert.equal(error.code, 'invalid_grant');
      return true;
    });
  });
});
