import type { AdminRequestContext } from '../../../guards/admin-context'
import { createSuperadminRepository } from '../../../repositories/superadmin-repository'
import { pageResponse, type Page, type PageRequest } from '../../../shared/pagination'
import type { AdminDependencies } from '../dependencies'
import { superadminResponse, type SuperadminResponse } from './responses'

/** Organisation managers see who owns their organisation. */
export async function listSuperadmins(
  d: AdminDependencies,
  context: AdminRequestContext,
  organisationId: string,
  page: PageRequest,
): Promise<Page<SuperadminResponse>> {
  await d.authorize(context.actor.id, 'organisation.manage', {
    organisationId,
    hospitalId: null,
  })
  const found = await createSuperadminRepository(d.db).list(organisationId, page)
  return pageResponse(found, superadminResponse)
}
