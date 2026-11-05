import type { AdminRequestContext } from '../../../guards/admin-context'
import { createAppUserRepository } from '../../../repositories/app-user-repository'
import { createSuperadminRepository } from '../../../repositories/superadmin-repository'
import { conflict, forbidden, notFound, unavailable } from '../../../shared/errors'
import type { AdminDependencies } from '../dependencies'

export interface RevokeSuperadminInput {
  readonly userId: string
  readonly reason: string
}

/** Remove the platform role, but never leave the installation without one. */
export async function revokeSuperadmin(
  d: AdminDependencies,
  context: AdminRequestContext,
  input: RevokeSuperadminInput,
): Promise<{ ok: true }> {
  if (!(await d.isPlatformAdmin(context.actor.id))) throw forbidden()

  const target = await createAppUserRepository(d.db).findById(input.userId)
  if (!target) throw notFound('Account not found.')

  const outcome = await d.transaction(async (db) => {
    const result = await createSuperadminRepository(db).revoke(context.actor.id, input.userId)
    if (result === 'removed') {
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
          metadata: { action: 'revoked', user_id: target.id },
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
  if (outcome === 'missing') throw notFound('That account is not a superadmin.')
  if (outcome === 'last') throw conflict('At least one superadmin is required.')
  return { ok: true }
}
