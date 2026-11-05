import type { AdminRequestContext } from '../../../guards/admin-context'
import { createAppUserRepository } from '../../../repositories/app-user-repository'
import { createSuperadminRepository } from '../../../repositories/superadmin-repository'
import { forbidden, notFound, unavailable } from '../../../shared/errors'
import type { AdminDependencies } from '../dependencies'

export interface GrantSuperadminInput {
  readonly email: string
  readonly reason: string
}

/** Give one existing account the platform role. Granting twice is harmless. */
export async function grantSuperadmin(
  d: AdminDependencies,
  context: AdminRequestContext,
  input: GrantSuperadminInput,
): Promise<{ ok: true }> {
  if (!(await d.isPlatformAdmin(context.actor.id))) throw forbidden()

  const target = await createAppUserRepository(d.db).findByEmail(
    input.email.trim().toLowerCase(),
  )
  if (!target) throw notFound('No account exists with that email address.')

  const outcome = await d.transaction(async (db) => {
    const result = await createSuperadminRepository(db).grant(context.actor.id, target.id)
    if (result === 'granted') {
      await d.audit.write(
        {
          actorUserId: context.actor.id,
          actorType: 'user',
          sessionId: context.sessionId,
          organisationId: null,
          hospitalId: null,
          eventType: 'platform.superadmin',
          outcome: 'success',
          targetType: 'user',
          targetId: target.id,
          requestId: context.requestId,
          reason: input.reason,
          reasonCode: 'platform.superadmin',
          ip: context.ip,
          userAgentHash: context.userAgentHash,
          metadata: { action: 'granted', user_id: target.id },
        },
        db,
      )
    }
    return result
  })

  if (outcome === 'forbidden') throw forbidden()
  if (outcome === 'missing_role') {
    throw unavailable('The superadmin role is not configured.')
  }
  return { ok: true }
}
