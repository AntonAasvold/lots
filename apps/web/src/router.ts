/** Tiny history-API router (Petvold-style). */

export type Route = {
  pattern: RegExp;
  name: string;
};

export type Match = {
  route: Route;
  params: Record<string, string>;
};

export function matchRoute(routes: Route[], path: string): Match | null {
  for (const route of routes) {
    const m = route.pattern.exec(path);
    if (m) return { route, params: { ...(m.groups ?? {}) } };
  }
  return null;
}

export function navigate(path: string): void {
  if (path === location.pathname + location.search) return;
  history.pushState(null, '', path);
  window.dispatchEvent(new Event('tk-navigate'));
}

export const ROUTES: Route[] = [
  { pattern: /^\/login\/?$/, name: 'login' },
  { pattern: /^\/callback\/?$/, name: 'callback' },
  { pattern: /^\/queues\/(?<queue>[a-z0-9_]+)\/?$/, name: 'queue' },
  { pattern: /^\/tickets\/new\/?$/, name: 'ticket-new' },
  { pattern: /^\/tickets\/(?<number>\d+)\/?$/, name: 'ticket' },
  { pattern: /^\/customers\/(?<id>[a-z0-9_]+)\/?$/, name: 'customer' },
  { pattern: /^\/help\/?$/, name: 'help' },
  { pattern: /^\/admin\/webhooks\/?$/, name: 'admin-webhooks' },
  { pattern: /^\/admin\/?$/, name: 'admin' },
  { pattern: /^\/?$/, name: 'home' },
];

export function defaultQueuePath(): string {
  return '/queues/mine_open';
}
