import type { DatabaseQuery } from '../db/pool'
import { dateField, integerField, isEmpty, rowRecord, stringField } from '../db/rows'
import { pageOf, type Page, type PageRequest } from '../shared/pagination'

/** One active superadmin membership in one organisation. */
export interface OrganisationSuperadmin {
  readonly membershipId: string
  readonly roleId: string
  readonly userId: string
  readonly email: string
  readonly displayName: string
  readonly grantedAt: Date
}

export interface SuperadminMember {
  readonly membershipId: string
  readonly userId: string
}

export interface SuperadminRepository {
  list(organisationId: string, page: PageRequest): Promise<Page<OrganisationSuperadmin>>
  find(organisationId: string, membershipId: string): Promise<OrganisationSuperadmin | null>
  findMember(organisationId: string, email: string): Promise<SuperadminMember | null>
  role(organisationId: string): Promise<string | null>
  count(organisationId: string): Promise<number>
  /** Serialise grant and revoke for one organisation. */
  lock(organisationId: string): Promise<void>
  /** True when this grant added the role; false when it was already held. */
  grant(membershipId: string, roleId: string, assignedBy: string, at: Date): Promise<boolean>
  revoke(
    membershipId: string,
    roleId: string,
    revokedBy: string,
    at: Date,
    reason: string,
  ): Promise<boolean>
}

const SUPERADMIN_SELECT = `
  select membership.id as membership_id,
         membership.user_id,
         role.id as role_id,
         app_user.email,
         app_user.display_name,
         membership_role.assigned_at as granted_at
    from control.membership as membership
    join identity.app_user as app_user on app_user.id = membership.user_id
    join control.membership_role as membership_role
      on membership_role.membership_id = membership.id
     and membership_role.revoked_at is null
     and membership_role.validity @> now()
    join control.role as role
      on role.id = membership_role.role_id
     and role.key = 'superadmin'
   where membership.organisation_id = $1
     and membership.hospital_id is null
     and membership.status = 'active'
     and membership.validity @> now()
`

/** SQL for organisation superadmins; the controller owns the policy. */
export function createSuperadminRepository(db: DatabaseQuery): SuperadminRepository {
  return {
    async list(organisationId, page) {
      const result = await db.query(
        `${SUPERADMIN_SELECT}
          order by app_user.email, membership.id
          limit $2 offset $3`,
        [organisationId, page.limit + 1, page.offset],
      )
      return pageOf(result.rows.map(mapSuperadmin), page)
    },

    async find(organisationId, membershipId) {
      const result = await db.query(
        `${SUPERADMIN_SELECT} and membership.id = $2`,
        [organisationId, membershipId],
      )
      return isEmpty(result) ? null : mapSuperadmin(result.rows[0])
    },

    async findMember(organisationId, email) {
      const result = await db.query(
        `select membership.id as membership_id, membership.user_id
           from control.membership as membership
           join identity.app_user as app_user on app_user.id = membership.user_id
          where membership.organisation_id = $1
            and membership.hospital_id is null
            and membership.status = 'active'
            and membership.validity @> now()
            and lower(app_user.email) = lower($2)
          limit 1`,
        [organisationId, email],
      )
      if (isEmpty(result)) return null
      const row = rowRecord(result.rows[0])
      return {
        membershipId: stringField(row, 'membership_id'),
        userId: stringField(row, 'user_id'),
      }
    },

    async role(organisationId) {
      const result = await db.query(
        `select id from control.role
          where organisation_id = $1 and key = 'superadmin'`,
        [organisationId],
      )
      return isEmpty(result) ? null : stringField(rowRecord(result.rows[0]), 'id')
    },

    async count(organisationId) {
      const result = await db.query(
        `select count(distinct membership.id)::int as count
           from control.membership as membership
           join control.membership_role as membership_role
             on membership_role.membership_id = membership.id
            and membership_role.revoked_at is null
            and membership_role.validity @> now()
           join control.role as role
             on role.id = membership_role.role_id
            and role.organisation_id = $1
            and role.key = 'superadmin'
          where membership.organisation_id = $1
            and membership.hospital_id is null
            and membership.status = 'active'
            and membership.validity @> now()`,
        [organisationId],
      )
      return integerField(rowRecord(result.rows[0]), 'count')
    },

    async lock(organisationId) {
      await db.query('select pg_advisory_xact_lock(hashtext($1))', [
        'organisation-superadmin:' + organisationId,
      ])
    },

    async grant(membershipId, roleId, assignedBy, at) {
      const existing = await db.query(
        `select 1 from control.membership_role
          where membership_id = $1 and role_id = $2
            and revoked_at is null and validity @> $3::timestamptz
          limit 1`,
        [membershipId, roleId, at],
      )
      if (!isEmpty(existing)) return false

      await db.query(
        `insert into control.membership_role
           (membership_id, role_id, assigned_by, assigned_at, validity)
         values ($1, $2, $3, $4, tstzrange($4, null, '[)'))
         on conflict do nothing`,
        [membershipId, roleId, assignedBy, at],
      )
      return true
    },

    async revoke(membershipId, roleId, revokedBy, at, reason) {
      const result = await db.query(
        `update control.membership_role
            set revoked_at = $4, revoked_by = $3, revoke_reason = $5,
                validity = tstzrange(lower(validity), $4, '[)')
          where membership_id = $1
            and role_id = $2
            and revoked_at is null
            and validity @> $4::timestamptz
          returning id`,
        [membershipId, roleId, revokedBy, at, reason],
      )
      return result.rows.length > 0
    },
  }
}

function mapSuperadmin(value: unknown): OrganisationSuperadmin {
  const row = rowRecord(value)
  return {
    membershipId: stringField(row, 'membership_id'),
    roleId: stringField(row, 'role_id'),
    userId: stringField(row, 'user_id'),
    email: stringField(row, 'email'),
    displayName: stringField(row, 'display_name'),
    grantedAt: dateField(row, 'granted_at'),
  }
}
