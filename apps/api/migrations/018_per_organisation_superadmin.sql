-- Up Migration
-- Superadmin belongs to one organisation, not the platform. It is an ordinary
-- organisation role instantiated from a template, so granting it is a
-- membership change, not a platform assignment.
set local lock_timeout = '5s';

-- Restore the platform role that 017 replaced. Platform administration is a
-- separate job from owning an organisation.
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
select assignment.user_id, platform_admin.id, assignment.assigned_by
  from control.platform_assignment as assignment
  join control.role as legacy on legacy.id = assignment.role_id
 cross join control.role as platform_admin
 where legacy.organisation_id is null
   and legacy.key = 'superadmin'
   and platform_admin.organisation_id is null
   and platform_admin.key = 'platform_admin'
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

-- One organisation role marks an owner. Reuse the versioned template path so
-- every organisation gets the role through the same function as other roles.
insert into control.role_template (key, scope)
values ('superadmin', 'organisation')
on conflict (key) do update set scope = excluded.scope;

insert into control.role_template_version (template_id, version, name)
select template.id, 1, 'Superadmin'
  from control.role_template as template
 where template.key = 'superadmin'
on conflict (template_id, version) do nothing;

insert into control.role_template_permission (template_version_id, permission_key)
select version.id, permission.key
  from control.role_template_version as version
  join control.role_template as template on template.id = version.template_id
  join control.permission on permission.key in (
    'organisation.manage',
    'hospital.manage',
    'membership.manage',
    'audit.read'
  )
 where template.key = 'superadmin' and version.version = 1
on conflict do nothing;

insert into audit.event_type (key, description, requires_reason, metadata_keys)
values (
  'organisation.superadmin',
  'An organisation superadmin changed.',
  true,
  array['action', 'membership_id', 'role_id']
)
on conflict (key) do update set
  description = excluded.description,
  requires_reason = excluded.requires_reason,
  metadata_keys = excluded.metadata_keys;

-- Existing organisations need the role before anyone can be granted it.
select control.instantiate_role_template(organisation.id, 'superadmin')
  from control.organisation as organisation;

-- Existing organisation administrators become the first superadmins, so no
-- organisation loses its owner when the platform role goes away.
insert into control.membership_role
  (membership_id, role_id, assigned_by, assigned_at, validity)
select distinct
       membership_role.membership_id,
       superadmin_role.id,
       membership_role.assigned_by,
       now(),
       tstzrange(now(), null, '[)')
  from control.membership_role as membership_role
  join control.role as admin_role
    on admin_role.id = membership_role.role_id
   and admin_role.key = 'org_admin'
  join control.membership as membership
    on membership.id = membership_role.membership_id
   and membership.hospital_id is null
   and membership.status = 'active'
   and membership.validity @> now()
  join control.role as superadmin_role
    on superadmin_role.organisation_id = membership.organisation_id
   and superadmin_role.key = 'superadmin'
 where membership_role.revoked_at is null
   and membership_role.validity @> now()
on conflict do nothing;

update control.schema_metadata
   set version = 13, migrated_at = now()
 where id = 1;

-- Down Migration
-- Remove the organisation role and restore the platform operator model.
delete from control.membership_role
 where role_id in (
   select id from control.role
    where organisation_id is not null and key = 'superadmin'
 );

delete from control.invitation_role
 where role_id in (
   select id from control.role
    where organisation_id is not null and key = 'superadmin'
 );

delete from control.role_permission
 where role_id in (
   select id from control.role
    where organisation_id is not null and key = 'superadmin'
 );

delete from control.role
 where organisation_id is not null and key = 'superadmin';

delete from control.role_template_permission
 where template_version_id in (
   select version.id
     from control.role_template_version as version
     join control.role_template as template on template.id = version.template_id
    where template.key = 'superadmin'
 );

delete from control.role_template_version
 where template_id in (
   select id from control.role_template where key = 'superadmin'
 );

delete from control.role_template where key = 'superadmin';

delete from audit.event_type as event_type
 where event_type.key = 'organisation.superadmin'
   and not exists (
     select 1 from audit.event as event where event.event_type = event_type.key
   );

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
