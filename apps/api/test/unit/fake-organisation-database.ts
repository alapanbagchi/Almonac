import type { OrganisationDatabaseProvisioner } from '../../src/db/organisation-database'
import { organisationDatabaseName } from '../../src/shared/organisation-database'

/** Deterministic stand-in: unit tests never create a real database. */
export function fakeOrganisationDatabase(): OrganisationDatabaseProvisioner {
  return {
    async provision(organisationId) {
      return organisationDatabaseName(organisationId)
    },
  }
}
