-- migrate:up

create table identity.agents (
  id            text primary key,
  issuer        text not null,
  subject       text not null,
  display_name  text not null,
  email         text not null,
  role          text not null check (role in ('admin', 'agent')),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (issuer, subject)
);

create table identity.groups (
  id            text primary key,
  name          text not null,
  description   text not null default '',
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table identity.group_members (
  group_id  text not null references identity.groups (id) on delete cascade,
  agent_id  text not null references identity.agents (id) on delete cascade,
  primary key (group_id, agent_id)
);

create index identity_agents_email_idx on identity.agents (email);
create index identity_group_members_agent_idx on identity.group_members (agent_id);

grant select, insert, update, delete on identity.agents to identity_service;
grant select, insert, update, delete on identity.groups to identity_service;
grant select, insert, update, delete on identity.group_members to identity_service;

-- migrate:down

drop table if exists identity.group_members;
drop table if exists identity.groups;
drop table if exists identity.agents;
