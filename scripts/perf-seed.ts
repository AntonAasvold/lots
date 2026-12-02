/**
 * Bulk-load tickets for NFR-07 benches. Default 100_000 rows.
 *
 *   PERF_TICKET_COUNT=100000 npm run perf:seed
 */
import pg from 'pg';
import { createId } from '../modules/common/src/index.ts';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is missing');
  process.exit(1);
}

const count = Math.max(1, Number(process.env.PERF_TICKET_COUNT ?? 100_000));
const batch = Math.min(5_000, Math.max(100, Number(process.env.PERF_BATCH ?? 2_000)));
const runId = process.env.PERF_RUN_ID ?? `perf-${Date.now()}`;

const pool = new pg.Pool({ connectionString: databaseUrl });

async function main(): Promise<void> {
  const groupId = createId('grp');
  const customerId = createId('cus');
  console.log(`Seeding ${count} tickets (batch ${batch}) run=${runId}`);

  await pool.query(
    `insert into identity.groups (id, name) values ($1, $2)
     on conflict (id) do nothing`,
    [groupId, `Perf ${runId}`],
  );
  await pool.query(
    `insert into customers.customers (id, external_ref, name, metadata)
     values ($1, $2, $3, $4::jsonb)
     on conflict (id) do nothing`,
    [customerId, `perf-${runId}`, 'Perf Kund', JSON.stringify({ seed: 'perf', run: runId })],
  );

  let inserted = 0;
  while (inserted < count) {
    const n = Math.min(batch, count - inserted);
    await pool.query(
      `insert into tickets.tickets
         (id, subject, description, status, priority, group_id, customer_id, source, metadata, tags)
       select
         'tkt_perf' || replace(gen_random_uuid()::text, '-', ''),
         'Perf ticket ' || g,
         '',
         (array['new','open','pending_customer','pending_internal','resolved','closed'])[1 + (g % 6)],
         (array['low','normal','high','urgent'])[1 + (g % 4)],
         $1,
         $2,
         'api',
         jsonb_build_object('seed', 'perf', 'run', $3::text),
         array['perf', $3::text]
       from generate_series($4::int, $5::int) as g`,
      [groupId, customerId, runId, inserted + 1, inserted + n],
    );
    inserted += n;
    console.log(`  ${inserted}/${count}`);
  }

  const total = await pool.query(
    `select count(*)::int as n from tickets.tickets where metadata->>'run' = $1`,
    [runId],
  );
  console.log(`Done. tickets for run=${runId}: ${total.rows[0]?.n}`);
  console.log(`Group ${groupId}, customer ${customerId}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
