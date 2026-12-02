/**
 * Typed agent-API client from contracts/agent.yaml (F3-02).
 */
import createClient from 'openapi-fetch';
import type { paths } from './schema.d.ts';
import type { Session } from '../auth.ts';

export type Api = ReturnType<typeof createClient<paths>>;

export type Problem = {
  status: number;
  title: string;
  detail?: string;
};

export function apiClient(baseUrl: string, session: Session): Api {
  const client = createClient<paths>({ baseUrl });
  client.use({
    async onRequest({ request }) {
      const token = await session.token();
      if (token) request.headers.set('authorization', `Bearer ${token}`);
      return request;
    },
  });
  return client;
}

export async function unwrap<T>(
  p: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await p;
  if (data !== undefined && response.ok) return data;
  const e = (error ?? {}) as Partial<Problem>;
  throw {
    status: response.status,
    title: e.title ?? response.statusText,
    ...(e.detail ? { detail: e.detail } : {}),
  } satisfies Problem;
}
