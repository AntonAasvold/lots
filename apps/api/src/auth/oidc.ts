import type { Context, MiddlewareHandler, Next } from 'hono';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import {
  findOrCreateAgent,
  listGroupsForAgent,
  type Agent,
  type AgentRole,
  type Group,
  type SqlClient,
} from '@lots/identity';
import { problem } from '../problem.ts';

export type AuthenticatedAgent = Agent & { groups: Group[] };

export type OidcConfig = {
  issuer: string;
  audience: string;
};

type Variables = {
  requestId: string;
  agent: AuthenticatedAgent;
};

export function createJwks(issuer: string) {
  const url = new URL(`${issuer.replace(/\/$/, '')}/protocol/openid-connect/certs`);
  return createRemoteJWKSet(url);
}

export function roleFromClaims(payload: JWTPayload): AgentRole {
  const realmAccess = payload.realm_access;
  const roles =
    realmAccess && typeof realmAccess === 'object' && realmAccess !== null && 'roles' in realmAccess
      ? (realmAccess as { roles?: unknown }).roles
      : undefined;
  if (Array.isArray(roles) && roles.includes('admin')) return 'admin';
  return 'agent';
}

export function profileFromClaims(
  issuer: string,
  payload: JWTPayload,
): {
  issuer: string;
  subject: string;
  display_name: string;
  email: string;
  role: AgentRole;
} {
  const subject = payload.sub;
  if (!subject) throw new Error('token missing sub');
  const email =
    typeof payload.email === 'string'
      ? payload.email
      : typeof payload.preferred_username === 'string'
        ? `${payload.preferred_username}@example.com`
        : `${subject}@example.com`;
  const display_name =
    typeof payload.name === 'string'
      ? payload.name
      : typeof payload.preferred_username === 'string'
        ? payload.preferred_username
        : email;
  return {
    issuer,
    subject,
    display_name,
    email,
    role: roleFromClaims(payload),
  };
}

export function oidcAuthMiddleware(opts: {
  config: OidcConfig;
  jwks: ReturnType<typeof createJwks>;
  db: SqlClient;
  /** Override verify for unit tests. */
  verify?: (token: string) => Promise<JWTPayload>;
}): MiddlewareHandler<{ Variables: Variables }> {
  const { config, jwks, db } = opts;

  return async (c: Context<{ Variables: Variables }>, next: Next) => {
    const path = c.req.path;
    if (
      /\/openapi\.(json|yaml)$/.test(path) ||
      /\/common\.yaml$/.test(path) ||
      path === '/openapi.json' ||
      path === '/openapi.yaml'
    ) {
      await next();
      return;
    }

    const header = c.req.header('authorization');
    if (!header?.startsWith('Bearer ')) {
      return problem(c, 401, 'Unauthenticated', 'Missing bearer token');
    }
    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      return problem(c, 401, 'Unauthenticated', 'Missing bearer token');
    }

    let payload: JWTPayload;
    try {
      if (opts.verify) {
        payload = await opts.verify(token);
      } else {
        const verified = await jwtVerify(token, jwks, {
          issuer: config.issuer,
          audience: config.audience,
        });
        payload = verified.payload;
      }
    } catch {
      return problem(c, 401, 'Unauthenticated', 'Invalid or expired token');
    }

    try {
      const profile = profileFromClaims(config.issuer, payload);
      const agent = await findOrCreateAgent(db, profile);
      if (!agent.active) {
        return problem(c, 401, 'Unauthenticated', 'Agent is inactive');
      }
      const groups = await listGroupsForAgent(db, agent.id);
      c.set('agent', { ...agent, groups });
    } catch {
      return problem(c, 401, 'Unauthenticated', 'Could not resolve agent');
    }

    await next();
  };
}
