import type { DatabaseQuery } from '../db/pool'
import { nullableDateField, rowRecord, stringField } from '../db/rows'
import { organisationDatabaseName } from '../shared/organisation-database'

export interface OrganisationDatabase {
  readonly organisationId: string
  readonly databaseName: string
  readonly provisionedAt: Date | null
}

export interface OrganisationDatabaseRepository {
  /** Register the tenant database before it exists; idempotent. */
  ensure(organisationId: string): Promise<OrganisationDatabase>
  markProvisioned(organisationId: string, at: Date): Promise<OrganisationDatabase>
}

const COLUMNS = 'organisation_id, database_name, provisioned_at'

/** Persistence for control.organisation_database: SQL and row mapping only. */
export function createOrganisationDatabaseRepository(
  db: DatabaseQuery,
): OrganisationDatabaseRepository {
  return {
    async ensure(organisationId) {
      // Upsert so the insert and the existing-row read are one round trip.
      const result = await db.query(
        `insert into control.organisation_database (organisation_id, database_name)
         values ($1, $2)
         on conflict (organisation_id) do update set database_name = excluded.database_name
         returning ${COLUMNS}`,
        [organisationId, organisationDatabaseName(organisationId)],
      )
      return mapDatabase(result.rows[0])
    },

    async markProvisioned(organisationId, at) {
      const result = await db.query(
        `update control.organisation_database
            set provisioned_at = $2
          where organisation_id = $1
          returning ${COLUMNS}`,
        [organisationId, at],
      )
      return mapDatabase(result.rows[0])
    },
  }
}

function mapDatabase(value: unknown): OrganisationDatabase {
  if (value === undefined) throw new Error('control.organisation_database write returned no row')

  const row = rowRecord(value)
  return {
    organisationId: stringField(row, 'organisation_id'),
    databaseName: stringField(row, 'database_name'),
    provisionedAt: nullableDateField(row, 'provisioned_at'),
  }
}
