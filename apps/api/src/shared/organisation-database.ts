/** The cluster-wide database name that holds one organisation's data. */
export const ORGANISATION_DATABASE_PREFIX = 'almonac_org_'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A deterministic name: the same organisation always maps to one database. */
export function organisationDatabaseName(organisationId: string): string {
  if (!UUID.test(organisationId)) throw new Error('organisation id is not a UUID')
  return ORGANISATION_DATABASE_PREFIX + organisationId.replaceAll('-', '').toLowerCase()
}
