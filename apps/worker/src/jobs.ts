import { purgeExpiredIdempotencyKeys } from '@lots/integrations';
import {
  autoCloseResolvedTicketsOnce,
  purgeExpiredTicketIdempotencyKeys,
  type SqlClient,
} from '@lots/tickets';

export type ScheduledJobsResult = {
  auto_closed: number;
  purged_ticket_keys: number;
  purged_integration_keys: number;
};

export type ScheduledJobsOptions = {
  resolvedDays?: number;
  idempotencyMaxAgeHours?: number;
  batchSize?: number;
  now?: Date;
};

/** TCK-08 auto-close + 24h idempotency purge (integrations + agent). */
export async function runScheduledJobsOnce(
  db: SqlClient,
  opts: ScheduledJobsOptions = {},
): Promise<ScheduledJobsResult> {
  const auto = await autoCloseResolvedTicketsOnce(db, {
    days: opts.resolvedDays,
    limit: opts.batchSize,
    now: opts.now,
  });
  const ticketKeys = await purgeExpiredTicketIdempotencyKeys(db, {
    maxAgeHours: opts.idempotencyMaxAgeHours,
    now: opts.now,
  });
  const integrationKeys = await purgeExpiredIdempotencyKeys(db, {
    maxAgeHours: opts.idempotencyMaxAgeHours,
    now: opts.now,
  });
  return {
    auto_closed: auto.closed,
    purged_ticket_keys: ticketKeys.deleted,
    purged_integration_keys: integrationKeys.deleted,
  };
}
