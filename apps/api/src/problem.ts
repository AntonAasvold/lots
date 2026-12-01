import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export function problem(
  c: Context,
  status: ContentfulStatusCode,
  title: string,
  detail?: string,
): Response {
  const requestId = c.get('requestId');
  return c.json(
    {
      type: `https://lots.example/problems/${status}`,
      title,
      status,
      detail,
      request_id: requestId,
    },
    status,
    { 'Content-Type': 'application/problem+json' },
  );
}
