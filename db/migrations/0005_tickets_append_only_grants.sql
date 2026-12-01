-- migrate:up

-- 0001's default privileges grant UPDATE/DELETE on new tables; messages and
-- ticket_events are append-only for the tickets service role.
revoke update, delete on tickets.messages from tickets_service;
revoke update, delete on tickets.ticket_events from tickets_service;

-- migrate:down

grant update, delete on tickets.messages to tickets_service;
grant update, delete on tickets.ticket_events to tickets_service;
