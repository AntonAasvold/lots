-- migrate:up

create table integrations.api_clients (
  id                 text primary key,
  name               text not null,
  key_prefix         text not null,
  key_hash           text not null,
  scopes             text[] not null default '{}',
  default_group_id   text,
  active             boolean not null default true,
  last_used_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (key_prefix)
);

create table integrations.webhook_endpoints (
  id              text primary key,
  api_client_id   text not null references integrations.api_clients (id) on delete cascade,
  url             text not null,
  secret          text not null,
  event_types     text[] not null default '{}',
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table integrations.webhook_deliveries (
  id                   text primary key,
  endpoint_id          text not null references integrations.webhook_endpoints (id) on delete cascade,
  event_id             text not null,
  status               text not null check (status in ('pending', 'delivered', 'failed')),
  attempts             int not null default 0 check (attempts >= 0),
  next_attempt_at      timestamptz,
  last_response_code   int,
  last_error           text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table integrations.inbox (
  consumer      text not null,
  event_id      text not null,
  processed_at  timestamptz not null default now(),
  primary key (consumer, event_id)
);

create table integrations.idempotency_keys (
  api_client_id  text not null references integrations.api_clients (id) on delete cascade,
  key            text not null,
  request_hash   text not null,
  response       jsonb not null,
  created_at     timestamptz not null default now(),
  primary key (api_client_id, key)
);

create table integrations.outbox (
  id            text primary key,
  type          text not null,
  subject       text not null,
  data          jsonb not null,
  created_at    timestamptz not null default now(),
  published_at  timestamptz
);

create index integrations_webhook_endpoints_client_idx
  on integrations.webhook_endpoints (api_client_id);
create index integrations_webhook_deliveries_pending_idx
  on integrations.webhook_deliveries (next_attempt_at)
  where status = 'pending';
create index integrations_idempotency_created_idx
  on integrations.idempotency_keys (created_at);
create index integrations_outbox_unpublished_idx
  on integrations.outbox (created_at)
  where published_at is null;

grant select, insert, update, delete on integrations.api_clients to integrations_service;
grant select, insert, update, delete on integrations.webhook_endpoints to integrations_service;
grant select, insert, update, delete on integrations.webhook_deliveries to integrations_service;
grant select, insert, delete on integrations.inbox to integrations_service;
grant select, insert, delete on integrations.idempotency_keys to integrations_service;
grant select, insert, update on integrations.outbox to integrations_service;

-- migrate:down

drop table if exists integrations.outbox;
drop table if exists integrations.idempotency_keys;
drop table if exists integrations.inbox;
drop table if exists integrations.webhook_deliveries;
drop table if exists integrations.webhook_endpoints;
drop table if exists integrations.api_clients;
