-- migrate:up

-- Agent-API idempotency (F2-04). Integrations reuse integrations.idempotency_keys (F4-03).
create table tickets.idempotency_keys (
  scope         text not null,
  key           text not null,
  request_hash  text not null,
  status_code   integer not null,
  response      jsonb not null,
  created_at    timestamptz not null default now(),
  primary key (scope, key)
);

create index tickets_idempotency_created_idx
  on tickets.idempotency_keys (created_at);

grant select, insert, delete on tickets.idempotency_keys to tickets_service;

-- migrate:down

drop table if exists tickets.idempotency_keys;
