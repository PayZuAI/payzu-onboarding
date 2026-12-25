import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { AccountOpeningError, isKnownCallback, signCallback, verifyCallback } from '../dist/esm/index.js';

const SECRET = 'segredo-do-tenant';
const NOW = new Date('2026-10-09T12:00:00Z');
const timestamp = String(Math.floor(NOW.getTime() / 1000));
const body = JSON.stringify({
  id: 'cb_1',
  event: 'proposal.decided',
  occurredAt: '2026-10-09T11:59:58.000Z',
  attempt: 1,
  proposal: { id: 'prop_1', status: 'APPROVED' },
  data: { status: 'APPROVED' },
});
const headersOf = (signature, ts = timestamp) => ({
  'X-Callback-Signature': signature,
  'X-Callback-Timestamp': ts,
  'x-callback-event': 'proposal.decided',
});

describe('signCallback', () => {
  it('assina timestamp.corpo com HMAC-SHA256 em hexadecimal', () => {
    const expected = `sha256=${createHmac('sha256', SECRET).update(`${timestamp}.${body}`).digest('hex')}`;
    assert.equal(signCallback(SECRET, timestamp, body), expected);
    assert.equal(signCallback(SECRET, timestamp, Buffer.from(body)), expected);
  });
});

describe('verifyCallback', () => {
  it('aceita a entrega assinada e devolve o envelope', () => {
    const envelope = verifyCallback({
      headers: headersOf(signCallback(SECRET, timestamp, body)),
      body,
      secret: SECRET,
      now: NOW,
    });
    assert.equal(envelope.id, 'cb_1');
    assert.equal(envelope.event, 'proposal.decided');
    assert.equal(envelope.proposal.id, 'prop_1');
  });

  it('aceita Headers do fetch e corpo em Buffer', () => {
    const headers = new Headers(headersOf(signCallback(SECRET, timestamp, body)));
    const envelope = verifyCallback({ headers, body: Buffer.from(body), secret: SECRET, now: NOW });
    assert.equal(envelope.id, 'cb_1');
  });

  it('recusa assinatura errada, segredo errado e corpo alterado', () => {
    const reject = (input, pattern) =>
      assert.throws(
        () => verifyCallback({ secret: SECRET, now: NOW, ...input }),
        (error) => {
          assert.ok(error instanceof AccountOpeningError);
          assert.equal(error.kind, 'invalid_request');
          assert.match(error.message, pattern);
          return true;
        },
      );
    reject({ headers: headersOf('sha256=00'), body }, /não confere/);
    reject({ headers: headersOf(signCallback('outro', timestamp, body)), body }, /não confere/);
    reject(
      { headers: headersOf(signCallback(SECRET, timestamp, body)), body: body.replace('APPROVED', 'REPROVED') },
      /não confere/,
    );
    reject({ headers: { 'x-callback-timestamp': timestamp }, body }, /sem assinatura/);
    // Fora do formato (bytes não ASCII, tamanho errado): recusa antes de comparar, nunca lança outro erro.
    reject({ headers: headersOf(`sha256=${'é'.repeat(64)}`), body }, /não confere/);
    reject({ headers: headersOf('sha256=abc'), body }, /não confere/);
    reject({ headers: headersOf(signCallback(SECRET, timestamp, body).toUpperCase()), body }, /não confere/);
  });

  it('recusa timestamp fora da janela e aceita dentro da tolerância informada', () => {
    const old = String(Number(timestamp) - 301);
    assert.throws(
      () =>
        verifyCallback({ headers: headersOf(signCallback(SECRET, old, body), old), body, secret: SECRET, now: NOW }),
      /fora da janela/,
    );
    const envelope = verifyCallback({
      headers: headersOf(signCallback(SECRET, old, body), old),
      body,
      secret: SECRET,
      now: NOW,
      toleranceSeconds: 600,
    });
    assert.equal(envelope.id, 'cb_1');
    assert.throws(
      () =>
        verifyCallback({
          headers: headersOf(signCallback(SECRET, 'abc', body), 'abc'),
          body,
          secret: SECRET,
          now: NOW,
        }),
      /fora da janela/,
    );
    for (const nonDigit of ['1e9', ` ${timestamp} `, `+${timestamp}`, `${timestamp}.0`]) {
      assert.throws(
        () =>
          verifyCallback({
            headers: headersOf(signCallback(SECRET, nonDigit, body), nonDigit),
            body,
            secret: SECRET,
            now: NOW,
          }),
        /fora da janela/,
        nonDigit,
      );
    }
    for (const badTolerance of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      assert.throws(
        () =>
          verifyCallback({
            headers: headersOf(signCallback(SECRET, old, body), old),
            body,
            secret: SECRET,
            now: NOW,
            toleranceSeconds: badTolerance,
          }),
        /Tolerância/,
      );
    }
    assert.throws(
      () =>
        verifyCallback({
          headers: headersOf(signCallback('', timestamp, body)),
          body,
          secret: '',
          now: NOW,
        }),
      /segredo/,
    );
    assert.throws(
      () =>
        verifyCallback({
          headers: headersOf(signCallback(SECRET, timestamp, body)),
          body,
          secret: SECRET,
          now: new Date('invalid'),
        }),
      /referência/,
    );
  });

  it('aceita a conta aberta (account_opening.delivered) e devolve a conta e o titular', () => {
    const account = { branch: '', accountNumber: '', providerAccountId: 'acc_1' };
    const holder = { name: 'Maria Silva', email: 'maria@exemplo.com.br', emailVerifiedAt: '2026-10-09T11:55:00.000Z' };
    const delivered = JSON.stringify({
      ...JSON.parse(body),
      event: 'account_opening.delivered',
      data: { status: 'DELIVERED', bankReference: 'prop_1', account, holder },
    });
    const envelope = verifyCallback({
      headers: headersOf(signCallback(SECRET, timestamp, delivered)),
      body: delivered,
      secret: SECRET,
      now: NOW,
    });
    assert.equal(envelope.event, 'account_opening.delivered');
    assert.deepEqual(envelope.data, { status: 'DELIVERED', bankReference: 'prop_1', account, holder });
  });

  it('aceita o resultado da autenticação facial, que não tem proposta, e recusa o que foge do formato dela', () => {
    const face = {
      id: 'face_1',
      external_id: 'login-1',
      status: 'approved',
      tax_id: '52998224725',
      rejection_reason: null,
      finished_at: '2026-10-09T11:59:58.000Z',
    };
    const updated = {
      id: 'cb_2',
      event: 'face_authentication.updated',
      occurredAt: '2026-10-09T11:59:58.000Z',
      attempt: 1,
      face_authentication: face,
      data: { status: 'approved', rejection_reason: null },
    };
    const verify = (payload) => {
      const signed = JSON.stringify(payload);
      const headers = headersOf(signCallback(SECRET, timestamp, signed));
      return verifyCallback({ headers, body: signed, secret: SECRET, now: NOW });
    };
    const envelope = verify(updated);
    assert.equal(isKnownCallback(envelope), true);
    assert.deepEqual(envelope, updated);
    const canceled = {
      ...updated,
      face_authentication: { ...face, status: 'canceled', tax_id: null, company_tax_id: null, rejection_reason: 'x' },
      data: { status: 'canceled', rejection_reason: 'x' },
    };
    assert.deepEqual(verify(canceled), canceled);
    for (const malformed of [
      { ...updated, face_authentication: undefined, proposal: { id: 'prop_1' } },
      { ...updated, face_authentication: { ...face, external_id: undefined } },
      { ...updated, face_authentication: { ...face, status: 'APPROVED' } },
      { ...updated, face_authentication: { ...face, tax_id: undefined } },
      { ...updated, face_authentication: { ...face, finished_at: 'ontem' } },
      { ...updated, data: { status: 'pending', rejection_reason: null } },
      { ...updated, data: { status: 'approved' } },
    ]) {
      assert.throws(() => verify(malformed), /fora do formato/, JSON.stringify(malformed));
    }
  });

  it('aceita a revogação do KYC (proposal.kyc_revoked) com os motivos', () => {
    const reasons = [{ code: '50', description: 'Documento ilegível' }];
    const revoked = JSON.stringify({
      ...JSON.parse(body),
      event: 'proposal.kyc_revoked',
      data: { reasons },
    });
    const envelope = verifyCallback({
      headers: headersOf(signCallback(SECRET, timestamp, revoked)),
      body: revoked,
      secret: SECRET,
      now: NOW,
    });
    assert.equal(envelope.event, 'proposal.kyc_revoked');
    assert.deepEqual(envelope.data, { reasons });
  });

  it('recusa motivo sem código ou com descrição fora do tipo e etapa que não é texto; aceita descrição nula', () => {
    const verifySigned = (variant) => {
      const signed = JSON.stringify({ ...JSON.parse(body), ...variant });
      return verifyCallback({
        headers: headersOf(signCallback(SECRET, timestamp, signed)),
        body: signed,
        secret: SECRET,
        now: NOW,
      });
    };
    const waitingData = (reasons, steps = ['DOCUMENTS']) => ({
      event: 'proposal.waiting_data',
      data: { status: 'WAITING_DATA', reasons, steps },
    });
    const revoked = (reasons) => ({ event: 'proposal.kyc_revoked', data: { reasons } });
    const reasons = [{ code: '50', description: null }];
    assert.deepEqual(verifySigned(waitingData(reasons)).data.reasons, reasons);
    assert.deepEqual(verifySigned(revoked(reasons)).data.reasons, reasons);
    const badReasons = [
      null,
      '50',
      {},
      { description: 'Documento ilegível' },
      { code: 50, description: 'Documento ilegível' },
      { code: null, description: 'Documento ilegível' },
      { code: '50' },
      { code: '50', description: 5 },
    ];
    for (const variant of [
      ...badReasons.flatMap((reason) => [waitingData([reason]), revoked([reason])]),
      waitingData([], [1]),
      waitingData([], [null]),
    ]) {
      assert.throws(() => verifySigned(variant), /fora do formato/, JSON.stringify(variant));
    }
  });

  it('aceita evento que esta versão não conhece e devolve data como chegou, para o integrador ignorar', () => {
    const data = { status: 'WHATEVER', nested: { value: 1 } };
    const unknown = JSON.stringify({ ...JSON.parse(body), event: 'proposal.renamed', data });
    const envelope = verifyCallback({
      headers: headersOf(signCallback(SECRET, timestamp, unknown)),
      body: unknown,
      secret: SECRET,
      now: NOW,
    });
    assert.equal(isKnownCallback(envelope), false);
    assert.equal(envelope.event, 'proposal.renamed');
    assert.equal(envelope.proposal.id, 'prop_1');
    assert.deepEqual(envelope.data, data);
    assert.equal(
      isKnownCallback(
        verifyCallback({ headers: headersOf(signCallback(SECRET, timestamp, body)), body, secret: SECRET, now: NOW }),
      ),
      true,
    );
  });

  it('recusa evento desconhecido sem o envelope inteiro, e com a assinatura errada', () => {
    const base = { ...JSON.parse(body), event: 'proposal.renamed' };
    for (const variant of [
      { ...base, id: 1 },
      { ...base, occurredAt: undefined },
      { ...base, attempt: '1' },
      { ...base, proposal: {} },
      { ...base, data: [] },
      { ...base, event: 7 },
    ]) {
      const signed = JSON.stringify(variant);
      assert.throws(
        () =>
          verifyCallback({
            headers: headersOf(signCallback(SECRET, timestamp, signed)),
            body: signed,
            secret: SECRET,
            now: NOW,
          }),
        /fora do formato/,
        signed,
      );
    }
    const unknown = JSON.stringify(base);
    assert.throws(
      () =>
        verifyCallback({
          headers: headersOf(signCallback('outro', timestamp, unknown)),
          body: unknown,
          secret: SECRET,
          now: NOW,
        }),
      /não confere/,
    );
  });

  it('evento desconhecido só passa com occurredAt em data e hora RFC 3339', () => {
    const verifyRenamed = (occurredAt) => {
      const signed = JSON.stringify({ ...JSON.parse(body), event: 'proposal.renamed', occurredAt });
      return verifyCallback({
        headers: headersOf(signCallback(SECRET, timestamp, signed)),
        body: signed,
        secret: SECRET,
        now: NOW,
      });
    };
    for (const occurredAt of ['2026-10-09T11:59:58Z', '2026-10-09T08:59:58.123456-03:00']) {
      assert.equal(verifyRenamed(occurredAt).occurredAt, occurredAt);
    }
    for (const occurredAt of [
      'invalido',
      '',
      '2026-10-09',
      '2026-10-09 11:59:58',
      '1760000000',
      '2026-13-45T25:61:61Z',
    ]) {
      assert.throws(() => verifyRenamed(occurredAt), /fora do formato/, occurredAt);
    }
  });

  it('recusa corpo assinado que não é um envelope, inclusive o que nem é JSON', () => {
    const broken = '{não é json';
    assert.throws(
      () =>
        verifyCallback({
          headers: headersOf(signCallback(SECRET, timestamp, broken)),
          body: broken,
          secret: SECRET,
          now: NOW,
        }),
      (error) => error instanceof AccountOpeningError && /fora do formato/.test(error.message),
    );
    for (const variant of [
      { ...JSON.parse(body), data: {} },
      { ...JSON.parse(body), data: { status: 'IN_ANALYSIS' } },
      { ...JSON.parse(body), event: 'proposal.waiting_data', data: { status: 'WAITING_DATA' } },
      { ...JSON.parse(body), event: 'proposal.kyc_revoked', data: {} },
      { ...JSON.parse(body), event: 'proposal.kyc_revoked', data: { reasons: 'Documento ilegível' } },
      { ...JSON.parse(body), event: 'account_opening.delivered', data: { status: 'DELIVERED' } },
      {
        ...JSON.parse(body),
        event: 'account_opening.delivered',
        data: { status: 'DELIVERED', bankReference: 'prop_1', account: { branch: '0001' } },
      },
      {
        ...JSON.parse(body),
        event: 'account_opening.delivered',
        data: {
          status: 'DELIVERED',
          bankReference: '',
          account: { branch: '', accountNumber: '', providerAccountId: 'acc_1' },
        },
      },
      {
        ...JSON.parse(body),
        event: 'account_opening.delivered',
        data: {
          status: 'DELIVERED',
          bankReference: 'prop_1',
          account: { branch: '', accountNumber: '', providerAccountId: '' },
          holder: { name: 'Maria Silva', email: 'maria@exemplo.com.br', emailVerifiedAt: null },
        },
      },
      {
        ...JSON.parse(body),
        event: 'account_opening.delivered',
        data: {
          status: 'DELIVERED',
          bankReference: 'prop_1',
          account: { branch: '', accountNumber: '', providerAccountId: 'acc_1' },
        },
      },
      {
        ...JSON.parse(body),
        event: 'account_opening.delivered',
        data: {
          status: 'DELIVERED',
          bankReference: 'prop_1',
          account: { branch: '', accountNumber: '', providerAccountId: 'acc_1' },
          holder: { name: '', email: 'maria@exemplo.com.br', emailVerifiedAt: null },
        },
      },
    ]) {
      const signed = JSON.stringify(variant);
      assert.throws(
        () =>
          verifyCallback({
            headers: headersOf(signCallback(SECRET, timestamp, signed)),
            body: signed,
            secret: SECRET,
            now: NOW,
          }),
        /fora do formato/,
        JSON.stringify(variant.data),
      );
    }
    const incomplete = JSON.stringify({ id: 'cb_1', event: 'proposal.decided' });
    assert.throws(
      () =>
        verifyCallback({
          headers: headersOf(signCallback(SECRET, timestamp, incomplete)),
          body: incomplete,
          secret: SECRET,
          now: NOW,
        }),
      /fora do formato/,
    );
    const raw = '"texto"';
    assert.throws(
      () =>
        verifyCallback({
          headers: headersOf(signCallback(SECRET, timestamp, raw)),
          body: raw,
          secret: SECRET,
          now: NOW,
        }),
      /fora do formato/,
    );
  });
});
