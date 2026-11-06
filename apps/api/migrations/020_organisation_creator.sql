-- Up Migration
-- Remember who created an organisation. A pending row left by a failed
-- provisioning can only be retried by its creator, so nobody else can take it
-- over and become its superadmin.
set local lock_timeout = '5s';

alter table control.organisation
  add column created_by_user_id uuid references identity.app_user(id) on delete set null;

update control.schema_metadata
   set version = 15, migrated_at = now()
 where id = 1;

-- Down Migration
alter table control.organisation drop column if exists created_by_user_id;

update control.schema_metadata
   set version = 14, migrated_at = now()
 where id = 1;
