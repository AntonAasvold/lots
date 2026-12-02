import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  markAttachmentReadyWithEventAndOutbox,
  type SqlClient,
} from '../src/index.ts';

test('MSG-05: markAttachmentReadyWithEventAndOutbox updates pending row', async () => {
  const events: unknown[] = [];
  const client: SqlClient = {
    query: async (text, params) => {
      if (text.includes('update tickets.attachments')) {
        assert.equal(params?.[0], 'att_1');
        assert.equal(params?.[1], 'tkt_1');
        return {
          rows: [
            {
              id: 'att_1',
              ticket_id: 'tkt_1',
              message_id: null,
              storage_key: 'k',
              filename: 'a.pdf',
              mime_type: 'application/pdf',
              size_bytes: 10,
              status: 'ready',
              created_at: '2026-12-02T00:00:00.000Z',
            },
          ],
        };
      }
      if (text.includes('insert into tickets.ticket_events')) {
        events.push(params);
        assert.match(text, /attachment\.ready/);
        assert.equal(params?.[1], 'agent');
        return { rows: [] };
      }
      if (text.includes('insert into tickets.outbox')) {
        return { rows: [] };
      }
      throw new Error(`unexpected sql: ${text}`);
    },
  };

  const ready = await markAttachmentReadyWithEventAndOutbox(client, {
    ticket_id: 'tkt_1',
    attachment_id: 'att_1',
    actor_type: 'agent',
    actor_id: 'agt_1',
  });
  assert.equal(ready?.status, 'ready');
  assert.equal(events.length, 1);
});

test('MSG-05: markAttachmentReady returns null when not pending', async () => {
  const client: SqlClient = {
    query: async () => ({ rows: [] }),
  };
  const ready = await markAttachmentReadyWithEventAndOutbox(client, {
    ticket_id: 'tkt_1',
    attachment_id: 'att_1',
    actor_type: 'agent',
  });
  assert.equal(ready, null);
});
