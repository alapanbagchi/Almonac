import { Client, type QueryResultRow } from 'pg'
import { loadConfig } from '../src/config'
import { createOrganisationDatabaseProvisioner } from '../src/db/organisation-database'
import { organisationDatabaseName } from '../src/shared/organisation-database'

interface PendingDatabase extends QueryResultRow {
  readonly organisation_id: string
  readonly database_name: string
}

/**
 * Create tenant databases for organisations registered before this feature.
 * Safe to run again: it only selects rows whose provisioned_at is null.
 */
const config = loadConfig()
const client = new Client({
  connectionString: config.databaseUrl,
  application_name: 'almonac-api-tenant-databases',
})
const provisioner = createOrganisationDatabaseProvisioner({
  adminUrl: config.databaseProvisionUrl,
})

try {
  await client.connect()
  const pending = await client.query<PendingDatabase>(
    `select organisation_id, database_name
       from control.organisation_database
      where provisioned_at is null
      order by created_at`,
  )

  for (const row of pending.rows) {
    const expected = organisationDatabaseName(row.organisation_id)
    if (expected !== row.database_name) {
      throw new Error(`registry name does not match organisation ${row.organisation_id}`)
    }
    await provisioner.provision(row.organisation_id)
    await client.query(
      'update control.organisation_database set provisioned_at = now() where organisation_id = $1',
      [row.organisation_id],
    )
    console.info(`[api] provisioned ${row.database_name}`)
  }

  console.info(`[api] tenant databases provisioned: ${pending.rows.length}`)
} finally {
  await client.end()
}
