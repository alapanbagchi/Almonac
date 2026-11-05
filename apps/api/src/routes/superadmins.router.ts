import { Elysia, t } from 'elysia'
import type { AdminDependencies } from '../controllers/admin/dependencies'
import { grantSuperadmin } from '../controllers/admin/superadmins/grant-superadmin'
import { listSuperadmins } from '../controllers/admin/superadmins/list-superadmins'
import { revokeSuperadmin } from '../controllers/admin/superadmins/revoke-superadmin'
import { adminContextOf, adminGuard } from '../guards/admin-context'
import { pageQuery, pageRequest, pageSchema, pageValues } from '../shared/pagination'
import { instant, okSchema, reason, reasonBody, routeDetail, uuid } from '../shared/validation'

const organisationParams = t.Object({ organisationId: uuid })

const superadminSchema = t.Object({
  membershipId: uuid,
  userId: uuid,
  email: t.String(),
  displayName: t.String(),
  grantedAt: instant,
})

/** Organisation superadmins. Each route checks organisation.manage itself. */
export function superadminsRouter(d: AdminDependencies) {
  return new Elysia({ name: 'admin.superadmins', prefix: '/v1/admin' })
    .use(adminGuard(d))
    .get(
      '/organisations/:organisationId/superadmins',
      {
        params: organisationParams,
        query: pageQuery,
        response: { 200: pageSchema(superadminSchema) },
        detail: routeDetail('List organisation superadmins'),
      },
      (context) =>
        listSuperadmins(
          d,
          adminContextOf(context),
          context.params.organisationId,
          pageRequest(pageValues(context)),
        ),
    )
    .post(
      '/organisations/:organisationId/superadmins',
      {
        params: organisationParams,
        body: t.Object({
          email: t.String({ format: 'email', minLength: 3, maxLength: 320 }),
          reason,
        }),
        response: { 200: okSchema },
        detail: routeDetail('Grant the superadmin role'),
      },
      (context) =>
        grantSuperadmin(d, adminContextOf(context), context.params.organisationId, context.body),
    )
    .post(
      '/organisations/:organisationId/superadmins/:membershipId/revoke',
      {
        params: t.Object({ organisationId: uuid, membershipId: uuid }),
        body: reasonBody,
        response: { 200: okSchema },
        detail: routeDetail('Revoke the superadmin role'),
      },
      (context) =>
        revokeSuperadmin(d, adminContextOf(context), context.params.organisationId, {
          membershipId: context.params.membershipId,
          reason: context.body.reason,
        }),
    )
}
