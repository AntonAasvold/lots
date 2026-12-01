-- migrate:up

create table customers.customers (
  id              text primary key,
  api_client_id   text,
  external_ref    text not null,
  name            text not null,
  email           text,
  phone           text,
  metadata        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique nulls not distinct (api_client_id, external_ref)
);

create index customers_email_idx on customers.customers (email);
create index customers_api_client_idx on customers.customers (api_client_id);

grant select, insert, update, delete on customers.customers to customers_service;

-- migrate:down

drop table if exists customers.customers;
