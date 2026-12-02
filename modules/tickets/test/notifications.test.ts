import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markNotificationsRead } from '../src/index.ts';

test('WRK-06: mark_all_read updates unread rows for the agent', async () => {
  const updated: string[] = [];
  const client = {
    async query(text: string, params: unknown[] = []) {
      if (text.includes('mark_all_read') || text.includes('read_at is null')) {
        assert.equal(params[0], 'agt_1');
        updated.push('all');
        return { rows: [{ id: 'ntf_1' }, { id: 'ntf_2' }] };
      }
      return { rows: [] };
    },
  };
  const count = await markNotificationsRead(client, 'agt_1', { mark_all_read: true });
  assert.equal(count, 2);
  assert.deepEqual(updated, ['all']);
});

test('WRK-06: empty ids without mark_all_read updates nothing', async () => {
  const client = {
    async query() {
      throw new Error('should not query');
    },
  };
  const count = await markNotificationsRead(client, 'agt_1', { ids: [] });
  assert.equal(count, 0);
});
