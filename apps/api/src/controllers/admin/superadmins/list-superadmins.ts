import type { AdminRequestContext } from '../../../guards/admin-context'
import { createSuperadminRepository } from '../../../repositories/superadmin-repository'
import { pageResponse, type Page, type PageRequest } from '../../../shared/pagination'
import { forbidden } from '../../../shared/errors'
import type { AdminDependencies } from '../dependencies'
import { superadminResponse, type SuperadminResponse } from './responses'

/** Only a platform manager may see who else can manage the platform. */
export async function listSuperadmins(
  d: AdminDependencies,
  context: AdminRequestContext,
  page: PageRequest,
): Promise<Page<SuperadminResponse>> {
  if (!(await d.isPlatformAdmin(context.actor.id))) throw forbidden()

  const found = await createSuperadminRepository(d.db).list(page)
  return pageResponse(found, superadminResponse)
}
