# ADR-018: One PostgreSQL database per organisation

- **Status:** Accepted
- **Date:** 2026-11-06
- **Deciders:** Architecture, Backend, Security, Operations
- **Supersedes:** ADR-002 (database per hospital)
- **Related:** ADR-001, ADR-008, ADR-011, ADR-014

## Context

An organisation is the tenant: it contracts with Almonac, owns hospitals and can
be backed up, restored, exported or removed as one unit. A hospital is a
clinical and authorisation scope inside that tenant, not a separate customer.

ADR-002 made the hospital the database boundary. That multiplies databases with
every hospital and leaves organisation-level data with no home. It also makes
cross-hospital reporting inside one organisation an exercise in fan-out.

## Decision

Each organisation gets its own PostgreSQL database. The database is the
structural tenant boundary.

- The registry database holds identity, organisations, hospitals, memberships,
  roles, the tenant database registry and audit. It holds no patient records.
- A tenant database holds that organisation's clinical and operational data.
  Hospitals remain row-level scopes inside it through `hospital_id`; they do not
  get their own databases.
- The database name is derived, never chosen:
  `almonac_org_<organisation UUID without dashes>`. The same organisation always
  maps to the same database, so provisioning is idempotent.
- `control.organisation_database` records the name and when provisioning
  completed. A check constraint enforces the derived name.
- Provisioning creates the database during organisation creation, records the
  registry row in the same control transaction, and marks it complete. A
  privileged `DATABASE_PROVISION_URL` login is used only for this operation.
- The organisation records its creator. A pending organisation left by a failed
  provisioning can only be retried by that member, so nobody else can adopt it
  and become its superadmin.
- The runtime role receives `CONNECT`; the default `PUBLIC` grant is revoked.
- Existing organisations are backfilled with `bun run db:tenants` because a SQL
  migration cannot run `CREATE DATABASE`.

## Consequences

Positive:

- A query connected to one tenant database cannot read another tenant's rows.
- Backup, restore, export, residency and deletion are per organisation.
- The number of databases follows paying tenants, not hospitals.

Negative:

- Connection management is per organisation: N pools per process, bounded and
  evicted when idle. A hard cap and `pgbouncer` remain the escape hatches.
- Tenant migrations must run against every organisation database and be tracked
  per database. A partially migrated fleet is a real failure mode.
- The provisioning login has `CREATEDB`. It must be separate from the request
  runtime login and available only to the provisioning path.
- `CREATE DATABASE` runs on a separate connection inside the control
  transaction. A later rollback can leave a database with no committed registry
  row; the deterministic name lets a retry adopt it. Orphan cleanup is a
  follow-up.
- Tenant databases share one cluster, superuser, backup process and failure
  domain. This is logical isolation, not infrastructure isolation.

## Alternatives considered

- **One database per hospital (ADR-002).** Strong clinical separation, but it
  makes the organisation — the actual customer and restore unit — a second-class
  boundary. Rejected.
- **One database shared by all tenants with `organisation_id` and RLS.** Fewer
  databases and simpler migrations, but one missing policy or privileged
  connection exposes everyone. Rejected.
- **One cluster per organisation.** Strongest isolation and scaling, highest
  cost. The per-database design can graduate to this without changing the API
  contract.

## Follow-ups

- Use a per-organisation database role and pool; the shared runtime role that
  has `CONNECT` today is a first step, not the final credential model.
- Create the tenant schema and its migration runner.
- Add backup, restore, drift detection and migration rollout per organisation.
- Define orphan-database detection and cleanup.
- Revisit ADR-011's clinical boundary wording: hospital authorisation stays,
  storage moves to the organisation database.
