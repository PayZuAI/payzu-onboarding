import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AccountOpening, AccountOpeningError } from '../dist/esm/index.js';

const BASE = 'https://api.exemplo.com.br';

const apiStub = (handler) => {
  const calls = [];
  // openapi-fetch calls fetch with a Request; the token exchange, with a URL and an init.
  const fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const call = {
      method: request.method,
      url: request.url,
      authorization: request.headers.get('authorization'),
      body: request.method === 'GET' ? null : await request.text(),
    };
    calls.push(call);
    return handler(call);
  };
  return { fetch, calls };
};

const json = (status, body, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': type } });

const clientOf = (stub, extra = {}) =>
  new AccountOpening({
    baseUrl: `${BASE}/`,
    audience: 'tenant',
    auth: { token: 'tok_fixo' },
    fetch: stub.fetch,
    ...extra,
  });

describe('AccountOpening', () => {
  it('cria a proposta com o token no header e devolve o corpo tipado', async () => {
    const stub = apiStub(() =>
      json(201, {
        id: 'prop_1',
        status: 'CREATED',
        delivery: 'LINK',
        journeyUrl: 'https://p/k3N9xQ2vL7',
        embedUrl: null,
      }),
    );
    const created = await clientOf(stub).proposals.create({
      clientCode: 'hub:1',
      type: 'COMPANY',
      taxId: '12345678000195',
      callbackUrl: 'https://hub.exemplo.com.br/callbacks',
    });
    assert.equal(created.id, 'prop_1');
    assert.equal(created.delivery, 'LINK');
    assert.equal(created.journeyUrl, 'https://p/k3N9xQ2vL7');
    assert.equal(created.embedUrl, null);
    assert.equal(stub.calls[0].method, 'POST');
    assert.equal(stub.calls[0].url, `${BASE}/v1/proposals`);
    assert.equal(stub.calls[0].authorization, 'Bearer tok_fixo');
    assert.equal(JSON.parse(stub.calls[0].body).callbackUrl, 'https://hub.exemplo.com.br/callbacks');
  });

  it('cria a proposta embutida só com embed e devolve a embedUrl', async () => {
    const stub = apiStub(() =>
      json(201, { id: 'prop_2', delivery: 'EMBEDDED', journeyUrl: null, embedUrl: 'https://p/embed/t?o=x&s=y' }),
    );
    const created = await clientOf(stub).proposals.create({
      clientCode: 'hub:2',
      type: 'COMPANY',
      taxId: '12345678000195',
      embed: { origin: 'https://hub.exemplo.com.br' },
    });
    assert.equal(created.delivery, 'EMBEDDED');
    assert.equal(created.embedUrl, 'https://p/embed/t?o=x&s=y');
    assert.equal(created.journeyUrl, null);
    assert.deepEqual(JSON.parse(stub.calls[0].body).embed, { origin: 'https://hub.exemplo.com.br' });
    assert.equal(JSON.parse(stub.calls[0].body).journey, undefined);
  });

  it('monta o caminho e a query das leituras', async () => {
    const stub = apiStub(() => json(200, { items: [], nextCursor: null }));
    const client = clientOf(stub);
    await client.proposals.get({ id: 'prop/1' });
    await client.proposals.get({ clientCode: 'hub:1' });
    await client.proposals.list({ status: ['IN_ANALYSIS', 'WAITING_DATA'], limit: 10 });
    await client.proposals.journey('prop_2');
    await client.proposals.files('prop_2');
    await client.settings.embed();
    assert.deepEqual(
      stub.calls.map((call) => `${call.method} ${call.url}`),
      [
        `GET ${BASE}/v1/proposals/lookup?id=prop%2F1`,
        `GET ${BASE}/v1/proposals/lookup?clientCode=hub%3A1`,
        `GET ${BASE}/v1/proposals?status=IN_ANALYSIS&status=WAITING_DATA&limit=10`,
        `GET ${BASE}/v1/proposals/prop_2/journey`,
        `GET ${BASE}/v1/proposals/prop_2/files`,
        `GET ${BASE}/v1/settings/embed`,
      ],
    );
  });

  it('autenticação facial: cria embutida, lista com filtros e consulta por id, no snake_case das rotas', async () => {
    const created = {
      id: 'face_1',
      external_id: 'login-1',
      status: 'pending',
      capture_url: 'https://verificacao.cliente.com.br/embed/k3N9xQ2vL7bT5wR8?h=app&s=y',
      expires_at: '2026-12-16T14:15:00.000Z',
    };
    const stub = apiStub((call) => {
      if (call.method === 'POST') return json(201, created);
      return json(
        200,
        call.url.includes('?') ? { items: [], next_cursor: null } : { id: 'face/1', status: 'approved' },
      );
    });
    const client = clientOf(stub);
    const input = {
      external_id: 'login-1',
      tax_id: '52998224725',
      embed: { host: 'app', return_url: 'meuapp://face' },
    };
    assert.deepEqual(await client.faceAuthentications.create(input), created);
    const page = await client.faceAuthentications.list({
      status: 'approved',
      created_from: '2026-12-16T00:00:00-03:00',
      limit: 10,
    });
    assert.equal(page.next_cursor, null);
    assert.equal((await client.faceAuthentications.get('face/1')).status, 'approved');
    assert.deepEqual(JSON.parse(stub.calls[0].body), input);
    assert.deepEqual(
      stub.calls.map((call) => `${call.method} ${call.url}`),
      [
        `POST ${BASE}/v1/face/authentications`,
        `GET ${BASE}/v1/face/authentications?status=approved&created_from=2026-12-16T00%3A00%3A00-03%3A00&limit=10`,
        `GET ${BASE}/v1/face/authentications/face%2F1`,
      ],
    );
  });

  it('mantém get(id) da versão 0.1.0 e envia o identificador só na query da nova rota', async () => {
    const stub = apiStub(() => json(200, { id: 'prop/1', status: 'APPROVED' }));
    const client = clientOf(stub);
    const proposal = await client.proposals.get('prop/1');
    assert.deepEqual(proposal, { id: 'prop/1', status: 'APPROVED' });
    assert.deepEqual(stub.calls, [
      { method: 'GET', url: `${BASE}/v1/proposals/lookup?id=prop%2F1`, authorization: 'Bearer tok_fixo', body: null },
    ]);
  });

  it('envia o documento no corpo de lookup sem expor CPF ou CNPJ na URL', async () => {
    const stub = apiStub(() => json(200, { id: 'prop_1' }));
    const client = clientOf(stub);
    for (const taxId of ['123.456.789-09', '12345678000195']) {
      assert.equal((await client.proposals.get({ taxId })).id, 'prop_1');
      const request = stub.calls.at(-1);
      assert.equal(request.url, `${BASE}/v1/proposals/lookup`);
      assert.equal(request.method, 'POST');
      assert.deepEqual(JSON.parse(request.body), { taxId });
    }
  });

  it('preserva o erro de proposta inexistente sem tentar a rota antiga', async () => {
    const stub = apiStub(() => json(404, { code: 'proposal_not_found' }, 'application/problem+json'));
    await assert.rejects(clientOf(stub).proposals.get('prop_1'), {
      kind: 'api',
      status: 404,
      code: 'proposal_not_found',
    });
    assert.equal(stub.calls.length, 1);
    assert.equal(stub.calls[0].url, `${BASE}/v1/proposals/lookup?id=prop_1`);
  });

  it('recusa identificadores inválidos ou ambíguos antes de consultar a API', async () => {
    const stub = apiStub(() => json(200, { id: 'prop_1' }));
    const client = clientOf(stub);
    for (const lookup of [
      undefined,
      null,
      '',
      '  ',
      {},
      { id: 1 },
      { taxId: '' },
      { clientCode: ' ' },
      { id: 'prop_1', extra: 'x' },
      { id: 'prop_1', extra: undefined },
      { id: 'prop_1', taxId: '12345678909' },
      { clientCode: 'a', taxId: 'b', id: 'c' },
    ]) {
      await assert.rejects(client.proposals.get(lookup), (error) => {
        assert.equal(error.kind, 'invalid_request');
        assert.equal(error.message, 'Informe só um entre id, clientCode e taxId.');
        return true;
      });
    }
    assert.equal(stub.calls.length, 0);
    assert.equal(typeof client.proposals.search, 'undefined');
  });

  it('ignora undefined apenas nos outros identificadores opcionais', async () => {
    const stub = apiStub(() => json(200, { id: 'prop_1' }));
    await clientOf(stub).proposals.get({ id: 'prop_1', clientCode: undefined, taxId: undefined });
    assert.equal(stub.calls[0].url, `${BASE}/v1/proposals/lookup?id=prop_1`);
  });

  it('manda corpo vazio por padrão no issue-link e o corpo informado nas ações', async () => {
    const stub = apiStub(() =>
      json(200, { id: 'prop_1', delivery: 'EMBEDDED', embedUrl: 'https://p/embed/t2?h=app&s=z' }),
    );
    const client = clientOf(stub);
    await client.proposals.issueLink('prop_1');
    await client.proposals.issueLink('prop_1', { embed: { host: 'app' }, expectedVersion: 3 });
    await client.proposals.cancel('prop_1', { expectedVersion: 4, reason: 'desistiu' });
    assert.equal(stub.calls[0].url, `${BASE}/v1/proposals/prop_1/actions/issue-link`);
    assert.deepEqual(JSON.parse(stub.calls[0].body), {});
    assert.deepEqual(JSON.parse(stub.calls[1].body), { embed: { host: 'app' }, expectedVersion: 3 });
    assert.equal(stub.calls[2].url, `${BASE}/v1/proposals/prop_1/actions/cancel`);
    assert.deepEqual(JSON.parse(stub.calls[2].body), { expectedVersion: 4, reason: 'desistiu' });
  });

  it('grava o cadastro do embutimento inteiro por PUT', async () => {
    const saved = { allowedOrigins: ['https://hub.exemplo.com.br'], returnUrls: ['meuapp://abertura'] };
    const stub = apiStub(() => json(200, saved));
    const result = await clientOf(stub).settings.updateEmbed(saved);
    assert.deepEqual(result, saved);
    assert.equal(stub.calls[0].method, 'PUT');
    assert.equal(stub.calls[0].url, `${BASE}/v1/settings/embed`);
    assert.deepEqual(JSON.parse(stub.calls[0].body), saved);
  });

  it('domínio próprio: pede, lê e remove, sem corpo na remoção', async () => {
    const requested = {
      active: null,
      pending: {
        host: 'conta.loja.exemplo',
        status: 'pending_dns',
        problem: 'cname_not_found',
        record: { type: 'CNAME', name: 'conta.loja.exemplo', value: '4f1c.dominios.exemplo' },
        requested_at: '2026-12-22T14:00:00.000Z',
        last_checked_at: null,
      },
    };
    const stub = apiStub((call) =>
      call.method === 'DELETE' ? new Response(null, { status: 204 }) : json(200, requested),
    );
    const { settings } = clientOf(stub);
    assert.deepEqual(await settings.updateDomain({ host: 'conta.loja.exemplo' }), requested);
    assert.equal((await settings.domain()).pending.record.value, '4f1c.dominios.exemplo');
    assert.equal(await settings.deleteDomain(), undefined);
    assert.deepEqual(
      stub.calls.map((call) => `${call.method} ${call.url}`),
      ['PUT', 'GET', 'DELETE'].map((method) => `${method} ${BASE}/v1/settings/domain`),
    );
    assert.deepEqual(JSON.parse(stub.calls[0].body), { host: 'conta.loja.exemplo' });
  });

  it('transforma Problem Details em erro tipado com código, status e requestId', async () => {
    const stub = apiStub(() =>
      json(
        409,
        {
          type: 'https://exemplo/errors/client_code_conflict',
          title: 'client_code_conflict',
          status: 409,
          detail: 'O clientCode já foi usado com outro conteúdo.',
          code: 'client_code_conflict',
          requestId: 'req_1',
          errors: [],
        },
        'application/problem+json',
      ),
    );
    await assert.rejects(clientOf(stub).proposals.create({ clientCode: 'x', type: 'PERSON' }), (error) => {
      assert.ok(error instanceof AccountOpeningError);
      assert.equal(error.kind, 'api');
      assert.equal(error.status, 409);
      assert.equal(error.code, 'client_code_conflict');
      assert.equal(error.requestId, 'req_1');
      assert.equal(error.message, 'O clientCode já foi usado com outro conteúdo.');
      assert.equal(error.problem.title, 'client_code_conflict');
      return true;
    });
  });

  it('trata resposta sem corpo e falha de rede sem deixar passar', async () => {
    const empty = apiStub(() => new Response(null, { status: 502 }));
    await assert.rejects(clientOf(empty).proposals.get({ id: 'p' }), (error) => {
      assert.equal(error.kind, 'api');
      assert.equal(error.status, 502);
      assert.equal(error.code, undefined);
      return true;
    });
    const down = {
      fetch: async () => {
        throw new TypeError('fetch failed');
      },
    };
    await assert.rejects(clientOf(down).proposals.get({ id: 'p' }), (error) => {
      assert.equal(error.kind, 'network');
      assert.ok(error.cause instanceof TypeError);
      return true;
    });
  });

  it('pedido para outro destino pelo api também não leva credencial sem TLS', async () => {
    const calls = [];
    const fetchApi = async (request) => {
      calls.push(request.url);
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const client = new AccountOpening({ baseUrl: BASE, audience: 'a', auth: { token: 't' }, fetch: fetchApi });
    await assert.rejects(client.api.GET('/v1/proposals', { baseUrl: 'http://api.exemplo.com.br' }), /https/);
    assert.deepEqual(calls, []);
  });

  it('exige baseUrl e audience', () => {
    assert.throws(() => new AccountOpening({ baseUrl: '', audience: 'a', auth: { token: 't' } }), /baseUrl/);
    assert.throws(() => new AccountOpening({ baseUrl: BASE, audience: ' ', auth: { token: 't' } }), /audience/);
    for (const baseUrl of ['http://api.exemplo.com.br', 'ftp://api', 'api.exemplo.com.br']) {
      assert.throws(() => new AccountOpening({ baseUrl, audience: 'a', auth: { token: 't' } }), /https/);
    }
    for (const baseUrl of ['http://localhost:8090', 'http://127.0.0.1:8090', 'http://[::1]:8090']) {
      assert.doesNotThrow(() => new AccountOpening({ baseUrl, audience: 'a', auth: { token: 't' } }));
    }
  });

  it('pede o token ao provedor a cada chamada e troca o ID token quando é esse o modo', async () => {
    let n = 0;
    const stub = apiStub((call) =>
      call.url.endsWith('/oauth/token')
        ? json(200, { access_token: `tok_${(n += 1)}`, token_type: 'Bearer', expires_in: 900 })
        : json(200, { id: 'p' }),
    );
    const client = clientOf(stub, { auth: { idToken: async () => 'id_token' } });
    await client.proposals.get({ id: 'p' });
    await client.proposals.get({ id: 'p' });
    assert.deepEqual(
      stub.calls.map((call) => call.authorization ?? call.url.split('/').pop()),
      ['token', 'Bearer tok_1', 'Bearer tok_1'],
    );
    assert.equal(await client.token(), 'tok_1');
  });

  it('funciona sem AbortSignal.any preservando o cancelamento do chamador e o timeout', async () => {
    const originalAny = AbortSignal.any;
    Object.defineProperty(AbortSignal, 'any', { value: undefined, configurable: true, writable: true });
    try {
      let seenSignal;
      const stub = {
        fetch: async (input, init) => {
          seenSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
          return json(200, { id: 'p_compat' });
        },
      };
      const result = await clientOf(stub, { timeoutMs: 5_000 }).proposals.get({ id: 'p_compat' });
      assert.equal(result.id, 'p_compat');
      assert.ok(seenSignal instanceof AbortSignal);

      const controller = new AbortController();
      const aborting = {
        fetch: async (_input, init) =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
            controller.abort(new Error('cancelado'));
          }),
      };
      await assert.rejects(
        clientOf(aborting, { timeoutMs: 5_000 }).api.GET('/v1/proposals/lookup', {
          params: { query: { id: 'p_1' } },
          signal: controller.signal,
        }),
        { message: 'cancelado' },
      );

      const stalling = {
        fetch: async (_input, init) =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
          }),
      };
      await assert.rejects(clientOf(stalling, { timeoutMs: 50 }).proposals.get({ id: 'p_timeout' }), (error) => {
        return error instanceof AccountOpeningError && error.kind === 'network';
      });
    } finally {
      Object.defineProperty(AbortSignal, 'any', { value: originalAny, configurable: true, writable: true });
    }
  });
});
