import { Client } from 'pg'
import { CONTROL_RUNTIME_ROLE } from './pool'
import { organisationDatabaseName } from '../shared/organisation-database'

/** The narrow capability organisation provisioning needs from PostgreSQL. */
export interface OrganisationDatabaseProvisioner {
  /** Create the tenant database if it is missing. Safe to call again. */
  provision(organisationId: string): Promise<string>
}

export interface ProvisionerOptions {
  readonly adminUrl: string
  readonly timeoutMs?: number
}

const CONNECT_TIMEOUT_MS = 5_000
const STATEMENT_TIMEOUT_MS = 30_000

/**
 * Create one database per organisation with a privileged login that the API
 * never uses for requests. The runtime role gets CONNECT; PUBLIC does not.
 */
export function createOrganisationDatabaseProvisioner(
  options: ProvisionerOptions,
): OrganisationDatabaseProvisioner {
  return {
    async provision(organisationId) {
      const name = organisationDatabaseName(organisationId)
      const client = new Client({
        connectionString: options.adminUrl,
        connectionTimeoutMillis: options.timeoutMs ?? CONNECT_TIMEOUT_MS,
        statement_timeout: STATEMENT_TIMEOUT_MS,
        application_name: 'almonac-api-provision',
      })

      try {
        await client.connect()
        const exists = await client.query('select 1 from pg_database where datname = $1', [name])
        if (exists.rowCount === 0) {
          // Identifiers cannot be parameters; the name is a validated UUID.
          await client.query(`create database ${quoteIdentifier(name)} template template0`)
        }
        await client.query(`revoke connect on database ${quoteIdentifier(name)} from public`)
        await client.query(
          `grant connect on database ${quoteIdentifier(name)} to ${quoteIdentifier(CONTROL_RUNTIME_ROLE)}`,
        )
        return name
      } finally {
        await client.end().catch(() => {})
      }
    },
  }
}

function quoteIdentifier(value: string): string {
  return '"' + value.replaceAll('"', '""') + '"'
}
