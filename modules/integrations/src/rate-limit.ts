/**
 * Per-client sliding window rate limit (NFR-06): 60 requests / minute.
 * In-memory; suitable for a single API process.
 */

export type RateLimitResult = { ok: true } | { ok: false; retry_after_sec: number };

export function createRateLimiter(opts?: {
  limit?: number;
  windowMs?: number;
  now?: () => number;
}): {
  check: (clientId: string) => RateLimitResult;
  reset: () => void;
} {
  const limit = opts?.limit ?? 60;
  const windowMs = opts?.windowMs ?? 60_000;
  const now = opts?.now ?? Date.now;
  const hits = new Map<string, number[]>();

  return {
    check(clientId: string): RateLimitResult {
      const t = now();
      const cutoff = t - windowMs;
      const prev = hits.get(clientId) ?? [];
      const recent = prev.filter((ts) => ts > cutoff);
      if (recent.length >= limit) {
        const oldest = recent[0]!;
        const retryAfterMs = oldest + windowMs - t;
        return { ok: false, retry_after_sec: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
      }
      recent.push(t);
      hits.set(clientId, recent);
      return { ok: true };
    },
    reset() {
      hits.clear();
    },
  };
}
