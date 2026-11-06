-- Up Migration
-- Every organisation is an isolated tenant with its own database. The registry
-- database keeps the control-plane rows (who the tenant is); the tenant
-- database keeps its data. A migration cannot run CREATE DATABASE, so existing
-- organisations start pending and are created by `bun run db:tenants`.
set local lock_timeout = '5s';

create table control.organisation_database (
  organisation_id uuid primary key references control.organisation(id) on delete restrict,
  database_name text not null unique,
  provisioned_at timestamptz,
  created_at timestamptz not null default now(),
  -- The name is derived, never chosen, so a registry row cannot point at another tenant.
  constraint organisation_database_name_check check (
    database_name = 'almonac_org_' || replace(organisation_id::text, '-', '')
  ),
  constraint organisation_database_provisioned_check check (
    provisioned_at is null or provisioned_at >= created_at
  )
);

comment on table control.organisation_database is
  'Registry of the one database that holds each organisation tenant data.';

insert into control.organisation_database (organisation_id, database_name)
select organisation.id, 'almonac_org_' || replace(organisation.id::text, '-', '')
  from control.organisation as organisation
on conflict (organisation_id) do nothing;

-- The runtime records the name and marks provisioning complete. Only an
-- operator may remove a registry row.
grant select, insert, update on control.organisation_database to almonac_app;

update control.schema_metadata
   set version = 14, migrated_at = now()
 where id = 1;

-- Down Migration
revoke all on control.organisation_database from almonac_app;
drop table if exists control.organisation_database;

update control.schema_metadata
   set version = 13, migrated_at = now()
 where id = 1;
