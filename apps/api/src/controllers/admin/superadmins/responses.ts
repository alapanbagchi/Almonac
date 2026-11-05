import type { OrganisationSuperadmin } from '../../../repositories/superadmin-repository'
import { instant } from '../../../shared/instant'

export interface SuperadminResponse {
  readonly membershipId: string
  readonly userId: string
  readonly email: string
  readonly displayName: string
  readonly grantedAt: string
}

export function superadminResponse(value: OrganisationSuperadmin): SuperadminResponse {
  return {
    membershipId: value.membershipId,
    userId: value.userId,
    email: value.email,
    displayName: value.displayName,
    grantedAt: instant(value.grantedAt),
  }
}
