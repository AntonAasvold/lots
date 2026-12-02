import { createId } from '@lots/common';

export type SqlClient = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: Array<Record<string, unknown>> }>;
};

export type AgentRole = 'admin' | 'agent';

export type Agent = {
  id: string;
  issuer: string;
  subject: string;
  display_name: string;
  email: string;
  role: AgentRole;
  active: boolean;
};

export type Group = {
  id: string;
  name: string;
  description: string;
  active: boolean;
};

export type AgentProfileInput = {
  issuer: string;
  subject: string;
  display_name: string;
  email: string;
  role: AgentRole;
};

export async function findAgentByIssuerSubject(
  client: SqlClient,
  issuer: string,
  subject: string,
): Promise<Agent | null> {
  const { rows } = await client.query(
    `select id, issuer, subject, display_name, email, role, active
       from identity.agents
      where issuer = $1 and subject = $2`,
    [issuer, subject],
  );
  const row = rows[0];
  if (!row) return null;
  return mapAgent(row);
}

export async function findOrCreateAgent(
  client: SqlClient,
  input: AgentProfileInput,
): Promise<Agent> {
  const existing = await findAgentByIssuerSubject(client, input.issuer, input.subject);
  if (existing) {
    if (
      existing.display_name !== input.display_name ||
      existing.email !== input.email ||
      existing.role !== input.role
    ) {
      await client.query(
        `update identity.agents
            set display_name = $2, email = $3, role = $4, updated_at = now()
          where id = $1`,
        [existing.id, input.display_name, input.email, input.role],
      );
      return { ...existing, display_name: input.display_name, email: input.email, role: input.role };
    }
    return existing;
  }

  const id = createId('agt');
  await client.query(
    `insert into identity.agents (id, issuer, subject, display_name, email, role)
     values ($1, $2, $3, $4, $5, $6)`,
    [id, input.issuer, input.subject, input.display_name, input.email, input.role],
  );
  return {
    id,
    issuer: input.issuer,
    subject: input.subject,
    display_name: input.display_name,
    email: input.email,
    role: input.role,
    active: true,
  };
}

export async function listGroupsForAgent(client: SqlClient, agentId: string): Promise<Group[]> {
  const { rows } = await client.query(
    `select g.id, g.name, g.description, g.active
       from identity.groups g
       join identity.group_members gm on gm.group_id = g.id
      where gm.agent_id = $1
      order by g.name`,
    [agentId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ''),
    active: Boolean(row.active),
  }));
}

export type AgentSummary = {
  id: string;
  display_name: string;
  email: string;
  role: AgentRole;
  active: boolean;
};

/** Active agents, optionally limited to a group (TCK-05 assign picker). */
export async function listAgents(
  client: SqlClient,
  opts: { group_id?: string; limit?: number } = {},
): Promise<{ data: AgentSummary[]; next_cursor: null }> {
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 100);
  const params: unknown[] = [];
  const where: string[] = ['a.active = true'];
  if (opts.group_id) {
    params.push(opts.group_id);
    where.push(
      `exists (select 1 from identity.group_members gm where gm.agent_id = a.id and gm.group_id = $${params.length})`,
    );
  }
  params.push(limit);
  const { rows } = await client.query(
    `select a.id, a.display_name, a.email, a.role, a.active
       from identity.agents a
      where ${where.join(' and ')}
      order by a.display_name asc, a.id asc
      limit $${params.length}`,
    params,
  );
  return {
    data: rows.map((row) => ({
      id: String(row.id),
      display_name: String(row.display_name),
      email: String(row.email),
      role: row.role === 'admin' ? 'admin' : 'agent',
      active: Boolean(row.active),
    })),
    next_cursor: null,
  };
}

export async function isAgentInGroup(
  client: SqlClient,
  agentId: string,
  groupId: string,
): Promise<boolean> {
  const { rows } = await client.query(
    `select 1 from identity.group_members where agent_id = $1 and group_id = $2`,
    [agentId, groupId],
  );
  return Boolean(rows[0]);
}

function mapAgent(row: Record<string, unknown>): Agent {
  return {
    id: String(row.id),
    issuer: String(row.issuer),
    subject: String(row.subject),
    display_name: String(row.display_name),
    email: String(row.email),
    role: row.role === 'admin' ? 'admin' : 'agent',
    active: Boolean(row.active),
  };
}
