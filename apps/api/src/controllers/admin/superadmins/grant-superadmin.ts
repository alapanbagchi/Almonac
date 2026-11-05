import type { AdminRequestContext } from '../../../guards/admin-context'
import { createSuperadminRepository } from '../../../repositories/superadmin-repository'
import { notFound, unavailable } from '../../../shared/errors'
import type { AdminDependencies } from '../dependencies'

export interface GrantSuperadminInput {
  readonly email: string
  readonly reason: string
}

/** Make an existing member a superadmin of this organisation. */
export async function grantSuperadmin(
  d: AdminDependencies,
  context: AdminRequestContext,
  organisationId: string,
  input: GrantSuperadminInput,
): Promise<{ ok: true }> {
  await d.authorize(context.actor.id, 'organisation.manage', {
    organisationId,
    hospitalId: null,
  })

  const member = await createSuperadminRepository(d.db).findMember(
    organisationId,
    input.email.trim().toLowerCase(),
  )
  if (member === null) {
    throw notFound('No active member has that email address.')
  }

  await d.transaction(async (db) => {
    const superadmins = createSuperadminRepository(db)
    const roleId = await superadmins.role(organisationId)
    if (roleId === null) throw unavailable('The superadmin role is not configured.')

    await superadmins.lock(organisationId)
    const added = await superadmins.grant(
      member.membershipId,
      roleId,
      context.actor.id,
      new Date(),
    )
    if (added) {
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
          targetId: member.membershipId,
          requestId: context.requestId,
          reason: input.reason,
          reasonCode: 'organisation.superadmin',
          ip: context.ip,
          userAgentHash: context.userAgentHash,
          metadata: { action: 'granted', membership_id: member.membershipId, role_id: roleId },
        },
        db,
      )
    }
    return added
  })

  return { ok: true }
}
