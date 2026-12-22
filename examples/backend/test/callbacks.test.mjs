import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { signCallback } from '@payzu/onboarding';

test('callbacks confirma a entrega sem imprimir dados bancários ou do titular', { timeout: 10000 }, async (t) => {
  const secret = 'test-secret';
  const cli = spawn(process.execPath, ['src/cli.ts', 'callbacks'], {
    cwd: new URL('..', import.meta.url),
    env: { PAYZU_AUDIENCE: 'test', PAYZU_CALLBACK_SECRET: secret, CALLBACK_PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => cli.kill());
  const lines = createInterface({ input: cli.stdout })[Symbol.asyncIterator]();
  const startup = (await lines.next()).value;
  const port = startup.match(/localhost:(\d+)/)[1];
  const send = async (event, id) => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({
      id,
      event,
      attempt: 2,
      occurredAt: new Date().toISOString(),
      proposal: { id: 'private-proposal' },
      data: {
        status: 'DELIVERED',
        bankReference: 'private-bank',
        account: { branch: 'private-branch', accountNumber: 'private-number', providerAccountId: 'private-account' },
        holder: { name: 'private-name', email: 'private@example.test', emailVerifiedAt: null },
      },
    });
    const response = await fetch(`http://127.0.0.1:${port}/`, {
      method: 'POST',
      body,
      headers: {
        'x-callback-timestamp': timestamp,
        'x-callback-signature': signCallback(secret, timestamp, body),
      },
    });
    assert.equal(response.status, 204);
    return JSON.parse((await lines.next()).value);
  };

  assert.deepEqual(await send('account_opening.delivered', 'cb_1'), {
    event: 'account_opening.delivered',
    id: 'cb_1',
    attempt: 2,
  });
  assert.deepEqual(await send('unknown\nprivate', 'invalid\nprivate'), {
    event: 'unknown',
    id: null,
    attempt: 2,
  });
});
