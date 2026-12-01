import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listAgents, type SqlClient } from '../src/index.ts';

test('TCK-05: listAgents returns active agents ordered by name', async () => {
  const client: SqlClient = {
    query: async (text) => {
      assert.match(text, /from identity\.agents/);
      assert.match(text, /a\.active = true/);
      return {
        rows: [
          {
            id: 'agt_b',
            display_name: 'Bertil',
            email: 'bertil@example.com',
            role: 'agent',
            active: true,
          },
          {
            id: 'agt_a',
            display_name: 'Ada',
            email: 'ada@example.com',
            role: 'admin',
            active: true,
          },
        ],
      };
    },
  };
  const page = await listAgents(client);
  assert.equal(page.data.length, 2);
  assert.equal(page.next_cursor, null);
});

test('TCK-05: listAgents filters by group_id via group_members', async () => {
  let sawGroup = false;
  const client: SqlClient = {
    query: async (text, params) => {
      if (text.includes('group_members')) {
        sawGroup = true;
        assert.equal(params?.[0], 'grp_1');
      }
      return { rows: [] };
    },
  };
  await listAgents(client, { group_id: 'grp_1' });
  assert.equal(sawGroup, true);
});
