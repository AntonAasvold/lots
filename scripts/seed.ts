/**
 * F1-08: fictitious demo data. Safe to re-run: clears seeded rows tagged with metadata.seed=true
 * or known seed ids, then inserts again.
 */
import { createHash } from 'node:crypto';
import pg from 'pg';
import { createId } from '../modules/common/src/index.ts';
import { insertTicketWithEventAndOutbox, withTransaction } from '../modules/tickets/src/index.ts';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is missing. Copy .env.example to .env.');
  process.exit(1);
}

const issuer = process.env.OIDC_ISSUER ?? 'http://127.0.0.1:8081/realms/lots';
const keycloakAdminUser = process.env.KEYCLOAK_ADMIN ?? 'admin';
const keycloakAdminPassword = process.env.KEYCLOAK_ADMIN_PASSWORD ?? 'admin';
const db = new pg.Client({ connectionString: databaseUrl });

/** Keycloak 26 puts `sub` in the `basic` scope; seed agents must use those subjects so login matches. */
async function keycloakSubjectsByUsername(
  usernames: string[],
): Promise<Map<string, string>> {
  const match = issuer.match(/^(https?:\/\/[^/]+)\/realms\/([^/]+)$/);
  if (!match) {
    throw new Error(`OIDC_ISSUER must look like http://host/realms/name, got ${issuer}`);
  }
  const [, base, realm] = match;
  const tokenRes = await fetch(`${base}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'admin-cli',
      username: keycloakAdminUser,
      password: keycloakAdminPassword,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Keycloak admin token failed: ${tokenRes.status}`);
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error('Keycloak admin token missing access_token');
  }

  const out = new Map<string, string>();
  for (const username of usernames) {
    const usersRes = await fetch(
      `${base}/admin/realms/${realm}/users?username=${encodeURIComponent(username)}&exact=true`,
      { headers: { Authorization: `Bearer ${tokenJson.access_token}` } },
    );
    if (!usersRes.ok) {
      throw new Error(`Keycloak user lookup failed for ${username}: ${usersRes.status}`);
    }
    const users = (await usersRes.json()) as Array<{ id?: string }>;
    const id = users[0]?.id;
    if (!id) {
      throw new Error(
        `Keycloak user ${username} not found in realm ${realm}. Is compose Keycloak up with lots-realm?`,
      );
    }
    out.set(username, id);
  }
  return out;
}

const FIRST_NAMES = [
  'Ada',
  'Bo',
  'Cleo',
  'Dag',
  'Ebba',
  'Frans',
  'Greta',
  'Hugo',
  'Ida',
  'Joel',
  'Kara',
  'Leo',
  'Mira',
  'Nils',
  'Olga',
  'Per',
  'Quinn',
  'Rita',
  'Stina',
  'Tore',
];

const SUBJECTS = [
  'Fakturafråga',
  'Felaktig leverans',
  'Byte av adress',
  'Tekniskt strul',
  'Återbetalning',
  'Produktinfo',
  'Kontoåtkomst',
  'Garantiärende',
];

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function clearSeedData(): Promise<void> {
  const seedTickets = `select id from tickets.tickets where metadata ? 'seed'`;
  // Child rows may lack the seed flag (e.g. later UI patches) — delete by ticket id.
  await db.query(`delete from tickets.notifications where ticket_id in (${seedTickets})`);
  await db.query(`delete from tickets.attachments where ticket_id in (${seedTickets})`);
  await db.query(`delete from tickets.messages where ticket_id in (${seedTickets})`);
  await db.query(`delete from tickets.ticket_events where ticket_id in (${seedTickets})`);
  await db.query(
    `delete from tickets.outbox where subject in (${seedTickets}) or data ? 'seed'`,
  );
  await db.query(`delete from tickets.tickets where metadata ? 'seed'`);
  await db.query(`delete from customers.customers where metadata ? 'seed'`);
  await db.query(`delete from identity.group_members`);
  await db.query(`delete from identity.groups where id like 'grp_seed%'`);
  // Drop seed agents and any auto-created OIDC twins for the same demo emails.
  await db.query(
    `delete from identity.agents
      where id like 'agt_seed%'
         or email in (
           'admin@example.com',
           'agent1@example.com',
           'agent2@example.com',
           'agent3@example.com'
         )`,
  );
  await db.query(`delete from integrations.idempotency_keys`);
  await db.query(`delete from integrations.webhook_deliveries`);
  await db.query(`delete from integrations.webhook_endpoints`);
  await db.query(`delete from integrations.api_clients where id like 'cli_seed%'`);
}

async function main(): Promise<void> {
  await db.connect();
  try {
    await clearSeedData();

    const adminId = 'agt_seedadmin000000000000000000001';
    const agentIds = [
      'agt_seedagent1000000000000000000001',
      'agt_seedagent2000000000000000000002',
      'agt_seedagent3000000000000000000003',
    ];
    const groupIds = ['grp_seedsupport000000000000000001', 'grp_seedbilling000000000000000001'];
    const clientId = 'cli_seedportal0000000000000000001';

    const subjects = await keycloakSubjectsByUsername(['admin', 'agent1', 'agent2', 'agent3']);

    await db.query(
      `insert into identity.agents (id, issuer, subject, display_name, email, role)
       values ($1, $2, $3, 'Ada Admin', 'admin@example.com', 'admin')`,
      [adminId, issuer, subjects.get('admin')],
    );
    const agentRows = [
      [agentIds[0], subjects.get('agent1')!, 'Alex Agent', 'agent1@example.com'],
      [agentIds[1], subjects.get('agent2')!, 'Sam Support', 'agent2@example.com'],
      [agentIds[2], subjects.get('agent3')!, 'Kim Handläggare', 'agent3@example.com'],
    ] as const;
    for (const [id, subject, name, email] of agentRows) {
      await db.query(
        `insert into identity.agents (id, issuer, subject, display_name, email, role)
         values ($1, $2, $3, $4, $5, 'agent')`,
        [id, issuer, subject, name, email],
      );
    }

    await db.query(
      `insert into identity.groups (id, name, description) values
         ($1, 'Support', 'Första linjen'),
         ($2, 'Fakturor', 'Betalningar och fakturor')`,
      groupIds,
    );
    await db.query(
      `insert into identity.group_members (group_id, agent_id) values
         ($1, $3), ($1, $4), ($2, $5), ($1, $6)`,
      [groupIds[0], groupIds[1], agentIds[0], agentIds[1], agentIds[2], adminId],
    );

    const testKey = 'tk_live_seed_lotsdemo-secret-value';
    await db.query(
      `insert into integrations.api_clients
         (id, name, key_prefix, key_hash, scopes, default_group_id)
       values ($1, 'Exempelportal', 'seed', $2, $3, $4)`,
      [clientId, sha256(testKey), ['tickets:write', 'tickets:read', 'customer'], groupIds[0]],
    );

    const customerIds: string[] = [];
    for (let i = 0; i < 20; i++) {
      const id = createId('cus');
      customerIds.push(id);
      const name = `${FIRST_NAMES[i]} Exempelsson`;
      await db.query(
        `insert into customers.customers
           (id, api_client_id, external_ref, name, email, phone, metadata)
         values ($1, $2, $3, $4, $5, $6, '{"seed":true}'::jsonb)`,
        [
          id,
          clientId,
          `cust-${String(i + 1).padStart(3, '0')}`,
          name,
          `${FIRST_NAMES[i]!.toLowerCase()}@example.com`,
          `070-${String(1000000 + i).slice(0, 7)}`,
        ],
      );
    }

    const statuses = [
      'new',
      'open',
      'pending_customer',
      'pending_internal',
      'resolved',
      'closed',
    ] as const;

    for (let i = 0; i < 100; i++) {
      const customerId = customerIds[i % customerIds.length]!;
      const groupId = groupIds[i % 2]!;
      const assigneeId = agentIds[i % agentIds.length]!;
      const status = statuses[i % statuses.length]!;
      const subject = `${SUBJECTS[i % SUBJECTS.length]} #${i + 1}`;

      await withTransaction(db, async (tx) => {
        const created = await insertTicketWithEventAndOutbox(tx, {
          subject,
          description: `Påhittat ärende ${i + 1} för demodata.`,
          customer_id: customerId,
          source: i % 3 === 0 ? 'api' : 'ui',
          status,
          priority: i % 5 === 0 ? 'high' : 'normal',
          group_id: groupId,
          assignee_id: assigneeId,
          api_client_id: clientId,
          external_ref: `seed-tkt-${i + 1}`,
          created_by: assigneeId,
          actor_type: 'agent',
          actor_id: assigneeId,
        });

        await tx.query(`update tickets.tickets set metadata = '{"seed":true}'::jsonb where id = $1`, [
          created.id,
        ]);
        await tx.query(
          `update tickets.ticket_events set data = data || '{"seed":true}'::jsonb where ticket_id = $1`,
          [created.id],
        );
        await tx.query(
          `update tickets.outbox set data = data || '{"seed":true}'::jsonb where subject = $1`,
          [created.id],
        );

        await tx.query(
          `insert into tickets.messages
             (id, ticket_id, body, internal, author_type, author_id, author_display_name)
           values
             ($1, $4, $5, false, 'customer', $6, $7),
             ($2, $4, $8, false, 'agent', $9, $10),
             ($3, $4, $11, true, 'agent', $9, $10)`,
          [
            createId('msg'),
            createId('msg'),
            createId('msg'),
            created.id,
            `Hej, jag behöver hjälp med ${subject.toLowerCase()}.`,
            customerId,
            FIRST_NAMES[i % FIRST_NAMES.length],
            'Tack för ditt meddelande, vi tittar på det.',
            assigneeId,
            'Alex Agent',
            'Intern notering: kolla orderhistorik.',
          ],
        );
      });
    }

    console.log(
      JSON.stringify({
        level: 'info',
        msg: 'seed complete',
        agents: 4,
        groups: 2,
        api_clients: 1,
        customers: 20,
        tickets: 100,
        api_key_once: testKey,
      }),
    );
  } finally {
    await db.end();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
