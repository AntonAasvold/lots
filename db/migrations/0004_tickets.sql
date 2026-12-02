-- migrate:up

create type tickets.ticket_status as enum (
  'new',
  'open',
  'pending_customer',
  'pending_internal',
  'resolved',
  'closed'
);

create type tickets.ticket_priority as enum (
  'low',
  'normal',
  'high',
  'urgent'
);

create type tickets.author_type as enum (
  'agent',
  'customer',
  'system',
  'integration'
);

create type tickets.ticket_source as enum (
  'ui',
  'api',
  'portal'
);

create sequence tickets.ticket_number_seq as bigint start with 10001 increment by 1;

create table tickets.tickets (
  id                 text primary key,
  number             bigint not null default nextval('tickets.ticket_number_seq'),
  subject            text not null,
  description        text not null default '',
  status             tickets.ticket_status not null default 'new',
  priority           tickets.ticket_priority not null default 'normal',
  group_id           text,
  assignee_id        text,
  customer_id        text not null,
  source             tickets.ticket_source not null,
  api_client_id      text,
  external_ref       text,
  metadata           jsonb not null default '{}'::jsonb,
  tags               text[] not null default '{}',
  created_by         text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  first_response_at  timestamptz,
  resolved_at        timestamptz,
  closed_at          timestamptz,
  search             tsvector not null default ''::tsvector,
  unique (number),
  unique nulls not distinct (api_client_id, external_ref)
);

alter sequence tickets.ticket_number_seq owned by tickets.tickets.number;

create table tickets.messages (
  id           text primary key,
  ticket_id    text not null references tickets.tickets (id) on delete restrict,
  body         text not null,
  internal     boolean not null default false,
  author_type  tickets.author_type not null,
  author_id    text,
  created_at   timestamptz not null default now()
);

create table tickets.attachments (
  id                 text primary key,
  ticket_id          text not null references tickets.tickets (id) on delete restrict,
  message_id         text references tickets.messages (id) on delete set null,
  storage_key        text not null,
  filename           text not null,
  mime_type          text not null,
  size_bytes         bigint not null check (size_bytes >= 0),
  status             text not null check (status in ('pending', 'ready')),
  uploaded_by_type   tickets.author_type not null,
  created_at         timestamptz not null default now()
);

create table tickets.ticket_events (
  id          bigserial primary key,
  ticket_id   text not null references tickets.tickets (id) on delete restrict,
  type        text not null,
  actor_type  tickets.author_type not null,
  actor_id    text,
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create table tickets.notifications (
  id          text primary key,
  agent_id    text not null,
  ticket_id   text not null references tickets.tickets (id) on delete cascade,
  type        text not null,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table tickets.outbox (
  id            text primary key,
  type          text not null,
  subject       text not null,
  data          jsonb not null,
  created_at    timestamptz not null default now(),
  published_at  timestamptz
);

-- Queue / list indexes (NFR-07)
create index tickets_assignee_status_idx on tickets.tickets (assignee_id, status) where assignee_id is not null;
create index tickets_group_status_idx on tickets.tickets (group_id, status) where group_id is not null;
create index tickets_status_updated_idx on tickets.tickets (status, updated_at desc);
create index tickets_priority_updated_idx on tickets.tickets (priority, updated_at desc);
create index tickets_customer_idx on tickets.tickets (customer_id);
create index tickets_api_client_idx on tickets.tickets (api_client_id) where api_client_id is not null;
create index tickets_tags_gin_idx on tickets.tickets using gin (tags);
create index tickets_search_gin_idx on tickets.tickets using gin (search);
create index tickets_messages_ticket_created_idx on tickets.messages (ticket_id, created_at);
create index tickets_events_ticket_created_idx on tickets.ticket_events (ticket_id, created_at);
create index tickets_notifications_agent_idx on tickets.notifications (agent_id, created_at desc);
create index tickets_outbox_unpublished_idx on tickets.outbox (created_at) where published_at is null;

create or replace function tickets.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger tickets_set_updated_at
  before update on tickets.tickets
  for each row execute function tickets.set_updated_at();

create or replace function tickets.refresh_search_and_notify()
returns trigger
language plpgsql
as $$
declare
  tid text;
  subj text;
  descr text;
  msg_body text;
begin
  if tg_table_name = 'tickets' then
    tid := new.id;
  else
    tid := coalesce(new.ticket_id, old.ticket_id);
  end if;

  select t.subject, t.description
    into subj, descr
    from tickets.tickets t
   where t.id = tid;

  select string_agg(m.body, ' ')
    into msg_body
    from tickets.messages m
   where m.ticket_id = tid
     and m.internal = false;

  update tickets.tickets
     set search = to_tsvector(
       'swedish',
       coalesce(subj, '') || ' ' || coalesce(descr, '') || ' ' || coalesce(msg_body, '')
     )
   where id = tid;

  perform pg_notify('ticket_changed', tid);
  return coalesce(new, old);
end;
$$;

create trigger tickets_search_notify
  after insert or update of subject, description, status, priority, group_id, assignee_id, tags
  on tickets.tickets
  for each row execute function tickets.refresh_search_and_notify();

create trigger messages_search_notify
  after insert on tickets.messages
  for each row execute function tickets.refresh_search_and_notify();

grant usage on type tickets.ticket_status to tickets_service;
grant usage on type tickets.ticket_priority to tickets_service;
grant usage on type tickets.author_type to tickets_service;
grant usage on type tickets.ticket_source to tickets_service;

grant select, insert, update, delete on tickets.tickets to tickets_service;
grant select, insert on tickets.messages to tickets_service;
grant select, insert, update, delete on tickets.attachments to tickets_service;
grant select, insert on tickets.ticket_events to tickets_service;
grant usage, select on sequence tickets.ticket_events_id_seq to tickets_service;
grant select, insert, update, delete on tickets.notifications to tickets_service;
grant select, insert, update on tickets.outbox to tickets_service;
grant usage, select on sequence tickets.ticket_number_seq to tickets_service;

-- migrate:down

drop trigger if exists messages_search_notify on tickets.messages;
drop trigger if exists tickets_search_notify on tickets.tickets;
drop trigger if exists tickets_set_updated_at on tickets.tickets;
drop function if exists tickets.refresh_search_and_notify();
drop function if exists tickets.set_updated_at();

drop table if exists tickets.outbox;
drop table if exists tickets.notifications;
drop table if exists tickets.ticket_events;
drop table if exists tickets.attachments;
drop table if exists tickets.messages;
drop table if exists tickets.tickets;
drop sequence if exists tickets.ticket_number_seq;

drop type if exists tickets.ticket_source;
drop type if exists tickets.author_type;
drop type if exists tickets.ticket_priority;
drop type if exists tickets.ticket_status;
