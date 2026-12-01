-- migrate:up

-- Multiple UI tickets may have null api_client_id and null external_ref.
-- Uniqueness only applies when an external_ref is present.
alter table tickets.tickets
  drop constraint if exists tickets_api_client_id_external_ref_key;

create unique index tickets_api_client_external_ref_uidx
  on tickets.tickets (api_client_id, external_ref)
  nulls not distinct
  where external_ref is not null;

-- migrate:down

drop index if exists tickets.tickets_api_client_external_ref_uidx;

alter table tickets.tickets
  add constraint tickets_api_client_id_external_ref_key
  unique nulls not distinct (api_client_id, external_ref);
