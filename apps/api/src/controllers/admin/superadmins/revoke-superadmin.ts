import type { AdminRequestContext } from '../../../guards/admin-context'
import { createSuperadminRepository } from '../../../repositories/superadmin-repository'
import { conflict, notFound } from '../../../shared/errors'
import type { AdminDependencies } from '../dependencies'

export interface RevokeSuperadminInput {
  readonly membershipId: string
  readonly reason: string
}

/** Remove the role, but leave the organisation with an owner. */
export async function revokeSuperadmin(
  d: AdminDependencies,
  context: AdminRequestContext,
  organisationId: string,
  input: RevokeSuperadminInput,
): Promise<{ ok: true }> {
  await d.authorize(context.actor.id, 'organisation.manage', {
    organisationId,
    hospitalId: null,
  })

  await d.transaction(async (db) => {
    const superadmins = createSuperadminRepository(db)
    await superadmins.lock(organisationId)

    const target = await superadmins.find(organisationId, input.membershipId)
    if (target === null) throw notFound('That member is not a superadmin.')
    if ((await superadmins.count(organisationId)) <= 1) {
      throw conflict('An organisation needs at least one superadmin.')
    }

    await superadmins.revoke(
      target.membershipId,
      target.roleId,
      context.actor.id,
      new Date(),
      input.reason,
    )
    await d.audit.write(
      {
        actorUserId: context.actor.id,
        actorType: 'user',
        sessionId: context.sessionId,
        organisationId,
        hospitalId: null,
        eventType: 'organisation.superadmin',
        outcome: 'success',
        targetType: 'membership',
        targetId: target.membershipId,
        requestId: context.requestId,
        reason: input.reason,
        reasonCode: 'organisation.superadmin',
        ip: context.ip,
        userAgentHash: context.userAgentHash,
        metadata: { action: 'revoked', membership_id: target.membershipId, role_id: target.roleId },
      },
      db,
    )
  })
  return { ok: true }
}
