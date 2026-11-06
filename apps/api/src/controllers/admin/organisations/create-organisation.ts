import type { AdminDependencies } from '../dependencies'
import type { AdminRequestContext } from '../../../guards/admin-context'
import { conflict, ruleViolation } from '../../../shared/errors'
import { RESERVED_ORGANISATION_SLUGS } from '../../../shared/organisation-slug'
import { provisionOrganisation } from './provision'
import { organisationResponse, type OrganisationResponse } from './responses'

export interface CreateOrganisationInput {
  readonly name: string
  readonly slug: string
}

const ROLE_TEMPLATES = [
  'superadmin',
  'org_admin',
  'hospital_admin',
  'clinician',
  'auditor',
] as const

/** Any signed-in member may create an organisation; they own what they create. */
export async function createOrganisation(
  d: AdminDependencies,
  context: AdminRequestContext,
  input: CreateOrganisationInput,
): Promise<OrganisationResponse> {
  if (RESERVED_ORGANISATION_SLUGS.has(input.slug)) {
    throw ruleViolation('That organisation address is reserved.')
  }
  const { organisation, provisioned } = await provisionOrganisation(d, context, {
    name: input.name,
    slug: input.slug,
    roleTemplates: ROLE_TEMPLATES,
    createdByUserId: context.actor.id,
    ownerUserId: context.actor.id,
  })
  if (!provisioned) throw conflict('An organisation with this address already exists.')
  return organisationResponse(organisation)
}
