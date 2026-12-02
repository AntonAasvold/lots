/**
 * F5-03: CLI demo of the customer portal against /customer/v1.
 * Asserts that internal fields never appear in responses (MSG-02, NFR-03).
 *
 * Usage:
 *   LOTS_API_BASE=http://127.0.0.1:18080 \
 *   LOTS_API_KEY=tk_live_seed_lotsdemo-secret-value \
 *   LOTS_CUSTOMER_REF=cust-001 \
 *   npm run portal:demo
 */
import assert from 'node:assert/strict';

const base = (process.env.LOTS_API_BASE ?? 'http://127.0.0.1:18080').replace(/\/$/, '');
const apiKey = process.env.LOTS_API_KEY ?? 'tk_live_seed_lotsdemo-secret-value';
const customerRef = process.env.LOTS_CUSTOMER_REF ?? `demo-${Date.now()}`;

function assertCustomerSafe(label: string, payload: unknown): void {
  const raw = JSON.stringify(payload);
  assert.equal(raw.includes('"assignee_id"'), false, `${label}: assignee_id leaked`);
  assert.equal(raw.includes('"group_id"'), false, `${label}: group_id leaked`);
  assert.equal(raw.includes('"internal":true'), false, `${label}: internal message leaked`);
}

async function customerFetch(
  path: string,
  opts: { method?: string; body?: unknown; idempotencyKey?: string } = {},
): Promise<{ status: number; body: unknown }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
  };
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (opts.idempotencyKey) {
    headers['Idempotency-Key'] = opts.idempotencyKey;
  }
  const res = await fetch(`${base}/customer/v1${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  if (!text) return { status: res.status, body: null };
  try {
    return { status: res.status, body: JSON.parse(text) as unknown };
  } catch {
    return { status: res.status, body: text };
  }
}

async function main(): Promise<void> {
  const runId = `${Date.now()}`;
  console.log(`Customer portal demo → ${base} as ${customerRef}`);

  const profile = await customerFetch(`/customers/${encodeURIComponent(customerRef)}`, {
    method: 'PUT',
    idempotencyKey: `demo-put-${runId}`,
    body: {
      name: 'Demo Kund',
      email: 'demo.kund@example.com',
    },
  });
  assert.equal(profile.status, 200, `PUT profile: ${JSON.stringify(profile.body)}`);
  assertCustomerSafe('profile', profile.body);

  const created = await customerFetch(`/customers/${encodeURIComponent(customerRef)}/tickets`, {
    method: 'POST',
    idempotencyKey: `demo-create-${runId}`,
    body: {
      subject: `Portal-demo ${runId}`,
      description: 'Skapat av scripts/customer-portal-demo.ts',
    },
  });
  assert.equal(created.status, 201, `POST ticket: ${JSON.stringify(created.body)}`);
  assertCustomerSafe('create', created.body);
  const ticket = created.body as { id: string; status: string; messages: unknown[] };
  assert.equal(ticket.status, 'received');
  assert.ok(Array.isArray(ticket.messages));

  const list = await customerFetch(`/customers/${encodeURIComponent(customerRef)}/tickets`);
  assert.equal(list.status, 200, `GET list: ${JSON.stringify(list.body)}`);
  assertCustomerSafe('list', list.body);

  const detail = await customerFetch(
    `/customers/${encodeURIComponent(customerRef)}/tickets/${ticket.id}`,
  );
  assert.equal(detail.status, 200, `GET detail: ${JSON.stringify(detail.body)}`);
  assertCustomerSafe('detail', detail.body);

  const reply = await customerFetch(
    `/customers/${encodeURIComponent(customerRef)}/tickets/${ticket.id}/messages`,
    {
      method: 'POST',
      idempotencyKey: `demo-msg-${runId}`,
      body: { body: 'Tack, jag kompletterar från portalen.' },
    },
  );
  assert.equal(reply.status, 201, `POST message: ${JSON.stringify(reply.body)}`);
  assertCustomerSafe('message', reply.body);

  const closed = await customerFetch(
    `/customers/${encodeURIComponent(customerRef)}/tickets/${ticket.id}/close`,
    {
      method: 'POST',
      idempotencyKey: `demo-close-${runId}`,
    },
  );
  assert.equal(closed.status, 200, `POST close: ${JSON.stringify(closed.body)}`);
  assertCustomerSafe('close', closed.body);
  assert.equal((closed.body as { status: string }).status, 'closed');

  console.log('OK – create/list/detail/reply/close utan läckage av interna fält.');
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
