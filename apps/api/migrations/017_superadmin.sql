-- Up Migration
-- One platform role decides who may create organisations. The runtime cannot
-- write the role catalogue, so a narrow security-definer function changes it.
set local lock_timeout = '5s';

insert into control.role (organisation_id, key, name, scope, is_system)
values (null, 'superadmin', 'Superadmin', 'platform', true)
on conflict (key) where organisation_id is null
do update set name = excluded.name;

insert into control.role_permission (role_id, permission_key)
select role.id, permission.key
  from control.role as role
  join control.permission as permission on permission.key = 'platform.manage'
 where role.organisation_id is null and role.key = 'superadmin'
on conflict do nothing;

-- Existing platform administrators keep the same capability under the new name.
insert into control.platform_assignment (user_id, role_id, assigned_by)
select assignment.user_id, superadmin.id, assignment.assigned_by
  from control.platform_assignment as assignment
  join control.role as legacy on legacy.id = assignment.role_id
 cross join control.role as superadmin
 where legacy.organisation_id is null
   and legacy.key = 'platform_admin'
   and superadmin.organisation_id is null
   and superadmin.key = 'superadmin'
on conflict do nothing;

delete from control.platform_assignment
 where role_id in (
   select id from control.role
    where organisation_id is null and key = 'platform_admin'
 );

delete from control.role_permission
 where role_id in (
   select id from control.role
    where organisation_id is null and key = 'platform_admin'
 );

delete from control.role
 where organisation_id is null and key = 'platform_admin';

insert into audit.event_type (key, description, requires_reason, metadata_keys)
values (
  'platform.superadmin',
  'A superadmin grant changed.',
  true,
  array['action', 'user_id']
)
on conflict (key) do update set
  description = excluded.description,
  requires_reason = excluded.requires_reason,
  metadata_keys = excluded.metadata_keys;

-- The first account on a new installation becomes the operator. Existing
-- installations already have a superadmin, so this returns false for them.
create or replace function control.bootstrap_superadmin(target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role_id uuid;
  v_earliest uuid;
  v_exists boolean;
begin
  perform pg_advisory_xact_lock(hashtext('control.superadmin'));

  select app_user.id
    into v_earliest
    from identity.app_user as app_user
   order by app_user.created_at, app_user.id
   limit 1;

  if v_earliest is null or v_earliest <> target_user_id then
    return false;
  end if;

  select exists (
    select 1
      from control.platform_assignment as assignment
      join control.role as role on role.id = assignment.role_id
     where role.organisation_id is null and role.key = 'superadmin'
  ) into v_exists;

  if v_exists then
    return false;
  end if;

  select role.id
    into v_role_id
    from control.role as role
   where role.organisation_id is null and role.key = 'superadmin';

  if v_role_id is null then
    return false;
  end if;

  insert into control.platform_assignment (user_id, role_id)
  values (target_user_id, v_role_id);

  return true;
end;
$$;

-- Only a current platform manager can grant or revoke. The function returns a
-- small outcome instead of raising, so the controller owns the HTTP answer.
create or replace function control.grant_superadmin(actor_id uuid, target_user_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role_id uuid;
  v_inserted integer;
begin
  perform pg_advisory_xact_lock(hashtext('control.superadmin'));

  if not exists (
    select 1
      from control.platform_assignment as assignment
      join control.role as role on role.id = assignment.role_id
      join control.role_permission as permission on permission.role_id = role.id
     where assignment.user_id = actor_id
       and role.scope = 'platform'
       and permission.permission_key = 'platform.manage'
  ) then
    return 'forbidden';
  end if;

  select role.id
    into v_role_id
    from control.role as role
   where role.organisation_id is null and role.key = 'superadmin';

  if v_role_id is null then
    return 'missing_role';
  end if;

  insert into control.platform_assignment (user_id, role_id, assigned_by)
  values (target_user_id, v_role_id, actor_id)
  on conflict do nothing;

  get diagnostics v_inserted = row_count;
  return case when v_inserted > 0 then 'granted' else 'already' end;
end;
$$;

create or replace function control.revoke_superadmin(actor_id uuid, target_user_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role_id uuid;
  v_count integer;
begin
  perform pg_advisory_xact_lock(hashtext('control.superadmin'));

  if not exists (
    select 1
      from control.platform_assignment as assignment
      join control.role as role on role.id = assignment.role_id
      join control.role_permission as permission on permission.role_id = role.id
     where assignment.user_id = actor_id
       and role.scope = 'platform'
       and permission.permission_key = 'platform.manage'
  ) then
    return 'forbidden';
  end if;

  select role.id
    into v_role_id
    from control.role as role
   where role.organisation_id is null and role.key = 'superadmin';

  if v_role_id is null then
    return 'missing_role';
  end if;

  if not exists (
    select 1 from control.platform_assignment
     where user_id = target_user_id and role_id = v_role_id
  ) then
    return 'missing';
  end if;

  select count(*) into v_count
    from control.platform_assignment
   where role_id = v_role_id;

  if v_count <= 1 then
    return 'last';
  end if;

  delete from control.platform_assignment
   where user_id = target_user_id and role_id = v_role_id;

  return 'removed';
end;
$$;

revoke all on function control.bootstrap_superadmin(uuid) from public;
revoke all on function control.grant_superadmin(uuid, uuid) from public;
revoke all on function control.revoke_superadmin(uuid, uuid) from public;
grant execute on function control.bootstrap_superadmin(uuid) to almonac_app;
grant execute on function control.grant_superadmin(uuid, uuid) to almonac_app;
grant execute on function control.revoke_superadmin(uuid, uuid) to almonac_app;

update control.schema_metadata
   set version = 12, migrated_at = now()
 where id = 1;

-- Down Migration
-- Move grants back to the old platform role, then remove the new one.
insert into control.role (organisation_id, key, name, scope, is_system)
values (null, 'platform_admin', 'Platform administrator', 'platform', true)
on conflict (key) where organisation_id is null
do update set name = excluded.name;

insert into control.role_permission (role_id, permission_key)
select role.id, permission.key
  from control.role as role
  join control.permission as permission on permission.key = 'platform.manage'
 where role.organisation_id is null and role.key = 'platform_admin'
on conflict do nothing;

insert into control.platform_assignment (user_id, role_id, assigned_by)
select assignment.user_id, legacy.id, assignment.assigned_by
  from control.platform_assignment as assignment
  join control.role as superadmin on superadmin.id = assignment.role_id
 cross join control.role as legacy
 where superadmin.organisation_id is null
   and superadmin.key = 'superadmin'
   and legacy.organisation_id is null
   and legacy.key = 'platform_admin'
on conflict do nothing;

delete from control.platform_assignment
 where role_id in (
   select id from control.role
    where organisation_id is null and key = 'superadmin'
 );

delete from control.role_permission
 where role_id in (
   select id from control.role
    where organisation_id is null and key = 'superadmin'
 );

delete from control.role
 where organisation_id is null and key = 'superadmin';

drop function if exists control.revoke_superadmin(uuid, uuid);
drop function if exists control.grant_superadmin(uuid, uuid);
drop function if exists control.bootstrap_superadmin(uuid);

delete from audit.event_type as event_type
 where event_type.key = 'platform.superadmin'
   and not exists (
     select 1 from audit.event as event where event.event_type = event_type.key
   );

update control.schema_metadata
   set version = 11, migrated_at = now()
 where id = 1;
