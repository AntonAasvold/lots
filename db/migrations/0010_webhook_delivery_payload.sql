-- migrate:up

-- F6-02: store CloudEvent payload on each delivery so F6-03 can POST without
-- re-reading the tickets outbox after published_at is set.
alter table integrations.webhook_deliveries
  add column payload jsonb not null default '{}'::jsonb;

alter table integrations.webhook_deliveries
  alter column payload drop default;

create unique index integrations_webhook_deliveries_endpoint_event_uidx
  on integrations.webhook_deliveries (endpoint_id, event_id);

-- migrate:down

drop index if exists integrations.integrations_webhook_deliveries_endpoint_event_uidx;
alter table integrations.webhook_deliveries drop column if exists payload;
