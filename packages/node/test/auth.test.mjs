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
    assert.equal(stub.calls[0].init.redirect, 'error');
    assert.ok(stub.calls[0].init.signal instanceof AbortSignal);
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

  it('valida timeoutMs como inteiro positivo dentro do limite do temporizador', () => {
    const stub = fetchStub([{ body: { access_token: 'tok_1', token_type: 'Bearer', expires_in: 900 } }]);
    for (const timeoutMs of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 31, 2 ** 32]) {
      assert.throws(
        () => new TokenExchange(() => 'id', { baseUrl: BASE, audience: 'tenant', fetch: stub.fetch, timeoutMs }),
        (error) => error instanceof AccountOpeningError && error.kind === 'invalid_request',
      );
    }
    for (const timeoutMs of [undefined, 1, 30_000, 2_147_483_647]) {
      assert.doesNotThrow(
        () => new TokenExchange(() => 'id', { baseUrl: BASE, audience: 'tenant', fetch: stub.fetch, timeoutMs }),
      );
    }
  });

  it('propaga TimeoutError quando o corpo da troca de token não termina antes de timeoutMs', async () => {
    const slowBodyFetch = async (_url, init) => {
      const signal = init.signal;
      return {
        ok: true,
        status: 200,
        json: () =>
          new Promise((_resolve, reject) => {
            if (signal.aborted) {
              reject(signal.reason);
              return;
            }
            signal.addEventListener('abort', () => reject(signal.reason), { once: true });
          }),
      };
    };
    const exchange = new TokenExchange(() => 'id', {
      baseUrl: BASE,
      audience: 'tenant',
      fetch: slowBodyFetch,
      timeoutMs: 30,
    });
    await assert.rejects(exchange.token(), (error) => {
      assert.ok(!(error instanceof AccountOpeningError));
      assert.equal(error.name, 'TimeoutError');
      return true;
    });
  });

  it('mantém erro de autenticação quando o corpo dentro do prazo não é JSON válido', async () => {
    const invalidJsonFetch = async () =>
      new Response('not-json', { status: 200, headers: { 'content-type': 'application/json' } });
    const exchange = new TokenExchange(() => 'id', {
      baseUrl: BASE,
      audience: 'tenant',
      fetch: invalidJsonFetch,
      timeoutMs: 5_000,
    });
    await assert.rejects(exchange.token(), (error) => {
      assert.ok(error instanceof AccountOpeningError);
      assert.equal(error.kind, 'auth');
      assert.equal(error.status, 200);
      return true;
    });
  });
});
