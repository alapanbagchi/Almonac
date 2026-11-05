import { Elysia, t } from 'elysia'
import type { AdminDependencies } from '../controllers/admin/dependencies'
import { grantSuperadmin } from '../controllers/admin/superadmins/grant-superadmin'
import { listSuperadmins } from '../controllers/admin/superadmins/list-superadmins'
import { revokeSuperadmin } from '../controllers/admin/superadmins/revoke-superadmin'
import { adminContextOf, adminGuard } from '../guards/admin-context'
import { pageQuery, pageRequest, pageSchema, pageValues } from '../shared/pagination'
import { instant, okSchema, reason, reasonBody, routeDetail, uuid } from '../shared/validation'

const superadminSchema = t.Object({
  userId: uuid,
  email: t.String(),
  displayName: t.String(),
  grantedAt: instant,
})

/** The platform operator list. Every route checks platform.manage itself. */
export function superadminsRouter(d: AdminDependencies) {
  return new Elysia({ name: 'admin.superadmins', prefix: '/v1/admin' })
    .use(adminGuard(d))
    .get(
      '/superadmins',
      {
        query: pageQuery,
        response: { 200: pageSchema(superadminSchema) },
        detail: routeDetail('List superadmins'),
      },
      (context) =>
        listSuperadmins(d, adminContextOf(context), pageRequest(pageValues(context))),
    )
    .post(
      '/superadmins',
      {
        body: t.Object({
          email: t.String({ format: 'email', minLength: 3, maxLength: 320 }),
          reason,
        }),
        response: { 200: okSchema },
        detail: routeDetail('Grant the superadmin role'),
      },
      (context) => grantSuperadmin(d, adminContextOf(context), context.body),
    )
    .post(
      '/superadmins/:userId/revoke',
      {
        params: t.Object({ userId: uuid }),
        body: reasonBody,
        response: { 200: okSchema },
        detail: routeDetail('Revoke the superadmin role'),
      },
      (context) =>
        revokeSuperadmin(d, adminContextOf(context), {
          userId: context.params.userId,
          reason: context.body.reason,
        }),
    )
}
