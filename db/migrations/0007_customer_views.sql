-- migrate:up

-- Denormalized at write time so customer views never join identity (module boundary).
alter table tickets.messages
  add column author_display_name text;

create or replace view tickets.customer_tickets as
select
  t.id,
  t.number,
  t.subject,
  t.description,
  case t.status
    when 'new' then 'received'
    when 'open' then 'in_progress'
    when 'pending_internal' then 'in_progress'
    when 'pending_customer' then 'awaiting_customer'
    when 'resolved' then 'closed'
    when 'closed' then 'closed'
  end as status,
  t.priority,
  t.customer_id,
  t.api_client_id,
  t.external_ref,
  t.source,
  t.created_at,
  t.updated_at,
  t.first_response_at,
  t.resolved_at,
  t.closed_at
from tickets.tickets t;

create or replace view tickets.customer_messages as
select
  m.id,
  m.ticket_id,
  m.body,
  m.author_type,
  m.author_display_name,
  m.created_at
from tickets.messages m
where m.internal = false;

grant select on tickets.customer_tickets to tickets_service;
grant select on tickets.customer_messages to tickets_service;

-- migrate:down

revoke select on tickets.customer_messages from tickets_service;
revoke select on tickets.customer_tickets from tickets_service;
drop view if exists tickets.customer_messages;
drop view if exists tickets.customer_tickets;
alter table tickets.messages drop column if exists author_display_name;
