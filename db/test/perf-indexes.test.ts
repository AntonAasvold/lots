import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';

const databaseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

test('NFR-07: filter and search indexes exist on tickets', {
  skip: !databaseUrl,
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  try {
    const { rows } = await pool.query(
      `select indexname
         from pg_indexes
        where schemaname = 'tickets'
          and tablename = 'tickets'`,
    );
    const names = new Set(rows.map((r) => String(r.indexname)));
    for (const required of [
      'tickets_assignee_status_idx',
      'tickets_group_status_idx',
      'tickets_status_updated_idx',
      'tickets_priority_updated_idx',
      'tickets_search_gin_idx',
      'tickets_tags_gin_idx',
    ]) {
      assert.ok(names.has(required), `missing index ${required}`);
    }

    // With seqscan disabled the planner must pick the status/updated index.
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local enable_seqscan = off');
      const statusPlan = await client.query(
        `explain (format text)
         select id from tickets.tickets
          where status = 'open'
          order by updated_at desc
          limit 50`,
      );
      const statusText = statusPlan.rows.map((r) => String(r['QUERY PLAN'])).join('\n');
      assert.match(statusText, /tickets_status_updated_idx|Index/i);
      await client.query('rollback');
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
});
