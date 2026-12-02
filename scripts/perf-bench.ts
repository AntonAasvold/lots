/**
 * NFR-07: queue list + search should stay under 300 ms p95 with a large dataset.
 *
 *   npm run perf:bench
 * Optional: PERF_P95_MS=300 PERF_SAMPLES=30
 */
import pg from 'pg';
import { listTicketsForAgent, type AgentActor } from '../modules/tickets/src/index.ts';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is missing');
  process.exit(1);
}

const samples = Math.max(5, Number(process.env.PERF_SAMPLES ?? 25));
const budgetMs = Math.max(50, Number(process.env.PERF_P95_MS ?? 300));

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx]!;
}

async function timeMs(fn: () => Promise<unknown>): Promise<number> {
  const t0 = performance.now();
  await fn();
  return performance.now() - t0;
}

async function main(): Promise<void> {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const db = { query: (text: string, params?: unknown[]) => pool.query(text, params) };

  const count = await pool.query(`select count(*)::int as n from tickets.tickets`);
  const n = Number(count.rows[0]?.n ?? 0);
  console.log(`tickets in db: ${n}`);
  if (n < 10_000) {
    console.warn('Warning: fewer than 10k tickets; NFR-07 targets 100k. Run npm run perf:seed first.');
  }

  const group = await pool.query(
    `select id from identity.groups order by created_at desc nulls last, id desc limit 1`,
  );
  const groupId = group.rows[0] ? String(group.rows[0].id) : null;
  const agent: AgentActor = {
    type: 'agent',
    id: 'agt_perf_bench',
    role: 'admin',
    group_ids: groupId ? [groupId] : [],
  };

  const listTimes: number[] = [];
  const searchTimes: number[] = [];
  for (let i = 0; i < samples; i++) {
    listTimes.push(
      await timeMs(() =>
        listTicketsForAgent(db, agent, { queue: 'all_groups', limit: 50, sort: 'updated_at' }),
      ),
    );
    searchTimes.push(
      await timeMs(() =>
        listTicketsForAgent(db, agent, {
          queue: 'all_groups',
          limit: 50,
          q: 'Perf',
          sort: 'updated_at',
        }),
      ),
    );
  }
  await pool.end();

  listTimes.sort((a, b) => a - b);
  searchTimes.sort((a, b) => a - b);
  const listP95 = percentile(listTimes, 95);
  const searchP95 = percentile(searchTimes, 95);
  console.log(
    JSON.stringify(
      {
        samples,
        budget_ms: budgetMs,
        list_p50_ms: Number(percentile(listTimes, 50).toFixed(1)),
        list_p95_ms: Number(listP95.toFixed(1)),
        search_p50_ms: Number(percentile(searchTimes, 50).toFixed(1)),
        search_p95_ms: Number(searchP95.toFixed(1)),
      },
      null,
      2,
    ),
  );

  if (listP95 >= budgetMs || searchP95 >= budgetMs) {
    console.error(`NFR-07 failed: p95 must be < ${budgetMs} ms`);
    process.exitCode = 1;
  } else {
    console.log(`NFR-07 ok: list and search p95 < ${budgetMs} ms`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
