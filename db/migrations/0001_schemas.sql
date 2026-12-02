-- migrate:up

-- Extensions available on Azure Database for PostgreSQL Flexible Server.
create extension if not exists pg_trgm;
create extension if not exists pgcrypto;
create extension if not exists unaccent;

-- One login role per module. Roles are cluster-wide; IF NOT EXISTS keeps
-- migrate against lots and lots_test idempotent.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'identity_service') then
    create role identity_service login password 'identity_service';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'customers_service') then
    create role customers_service login password 'customers_service';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'tickets_service') then
    create role tickets_service login password 'tickets_service';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'integrations_service') then
    create role integrations_service login password 'integrations_service';
  end if;
end
$$;

create schema identity authorization current_user;
create schema customers authorization current_user;
create schema tickets authorization current_user;
create schema integrations authorization current_user;

revoke all on schema identity from public;
revoke all on schema customers from public;
revoke all on schema tickets from public;
revoke all on schema integrations from public;

grant usage on schema identity to identity_service;
grant usage on schema customers to customers_service;
grant usage on schema tickets to tickets_service;
grant usage on schema integrations to integrations_service;

alter default privileges in schema identity
  grant select, insert, update, delete on tables to identity_service;
alter default privileges in schema customers
  grant select, insert, update, delete on tables to customers_service;
alter default privileges in schema tickets
  grant select, insert, update, delete on tables to tickets_service;
alter default privileges in schema integrations
  grant select, insert, update, delete on tables to integrations_service;

alter default privileges in schema identity
  grant usage, select on sequences to identity_service;
alter default privileges in schema customers
  grant usage, select on sequences to customers_service;
alter default privileges in schema tickets
  grant usage, select on sequences to tickets_service;
alter default privileges in schema integrations
  grant usage, select on sequences to integrations_service;

-- migrate:down

drop schema if exists integrations cascade;
drop schema if exists tickets cascade;
drop schema if exists customers cascade;
drop schema if exists identity cascade;

drop extension if exists unaccent;
drop extension if exists pgcrypto;
drop extension if exists pg_trgm;

-- Roles are left in place: they are shared by lots and lots_test.
