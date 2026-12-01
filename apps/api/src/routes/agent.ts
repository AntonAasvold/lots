import { Hono } from 'hono';
import type { AuthenticatedAgent } from '../auth/oidc.ts';

type Variables = {
  requestId: string;
  agent: AuthenticatedAgent;
};

export function agentRoutes(): Hono<{ Variables: Variables }> {
  const app = new Hono<{ Variables: Variables }>();

  app.get('/me', (c) => {
    const agent = c.get('agent');
    return c.json({
      id: agent.id,
      display_name: agent.display_name,
      email: agent.email,
      role: agent.role,
      active: agent.active,
      groups: agent.groups.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        active: g.active,
      })),
    });
  });

  return app;
}
