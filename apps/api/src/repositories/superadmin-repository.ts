import type { DatabaseQuery } from '../db/pool'
import { booleanField, dateField, rowRecord, stringField } from '../db/rows'
import { pageOf, type Page, type PageRequest } from '../shared/pagination'

export interface Superadmin {
  readonly userId: string
  readonly email: string
  readonly displayName: string
  readonly grantedAt: Date
}

export type GrantOutcome = 'granted' | 'already' | 'forbidden' | 'missing_role'
export type RevokeOutcome = 'removed' | 'missing' | 'last' | 'forbidden' | 'missing_role'

export interface SuperadminRepository {
  list(page: PageRequest): Promise<Page<Superadmin>>
  /** The first account on a fresh installation becomes the operator. */
  bootstrap(userId: string): Promise<boolean>
  grant(actorId: string, userId: string): Promise<GrantOutcome>
  revoke(actorId: string, userId: string): Promise<RevokeOutcome>
}

const SUPERADMIN_QUERY = `
  select app_user.id, app_user.email, app_user.display_name, assignment.created_at
    from control.platform_assignment as assignment
    join control.role as role
      on role.id = assignment.role_id
     and role.organisation_id is null
     and role.key = 'superadmin'
    join identity.app_user as app_user on app_user.id = assignment.user_id
`

export function createSuperadminRepository(db: DatabaseQuery): SuperadminRepository {
  return {
    async list(page) {
      const result = await db.query(
        `${SUPERADMIN_QUERY}
          order by app_user.email
          limit $1 offset $2`,
        [page.limit + 1, page.offset],
      )
      return pageOf(result.rows.map(mapSuperadmin), page)
    },

    async bootstrap(userId) {
      const result = await db.query(
        'select control.bootstrap_superadmin($1) as bootstrapped',
        [userId],
      )
      return booleanField(rowRecord(result.rows[0]), 'bootstrapped')
    },

    async grant(actorId, userId) {
      const result = await db.query(
        'select control.grant_superadmin($1, $2) as outcome',
        [actorId, userId],
      )
      return grantOutcome(rowRecord(result.rows[0]))
    },

    async revoke(actorId, userId) {
      const result = await db.query(
        'select control.revoke_superadmin($1, $2) as outcome',
        [actorId, userId],
      )
      return revokeOutcome(rowRecord(result.rows[0]))
    },
  }
}

function mapSuperadmin(value: unknown): Superadmin {
  const row = rowRecord(value)
  return {
    userId: stringField(row, 'id'),
    email: stringField(row, 'email'),
    displayName: stringField(row, 'display_name'),
    grantedAt: dateField(row, 'created_at'),
  }
}

function grantOutcome(row: Record<string, unknown>): GrantOutcome {
  const outcome = stringField(row, 'outcome')
  if (outcome === 'granted' || outcome === 'already' || outcome === 'forbidden') {
    return outcome
  }
  if (outcome === 'missing_role') return outcome
  throw new Error('database returned an unknown superadmin outcome')
}

function revokeOutcome(row: Record<string, unknown>): RevokeOutcome {
  const outcome = stringField(row, 'outcome')
  if (
    outcome === 'removed' ||
    outcome === 'missing' ||
    outcome === 'last' ||
    outcome === 'forbidden'
  ) {
    return outcome
  }
  if (outcome === 'missing_role') return outcome
  throw new Error('database returned an unknown superadmin outcome')
}
