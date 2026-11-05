import type { Superadmin } from '../../../repositories/superadmin-repository'
import { instant } from '../../../shared/instant'

export interface SuperadminResponse {
  readonly userId: string
  readonly email: string
  readonly displayName: string
  readonly grantedAt: string
}

export function superadminResponse(value: Superadmin): SuperadminResponse {
  return {
    userId: value.userId,
    email: value.email,
    displayName: value.displayName,
    grantedAt: instant(value.grantedAt),
  }
}
