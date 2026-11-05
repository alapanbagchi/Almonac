import "server-only";

import { redirect } from "next/navigation";

import { defaultLanding, landingPath } from "./landing";
import { getSession } from "./session";

/**
 * Signing in again from an auth screen is a dead end. This is a UX shortcut;
 * every protected route still authorises server-side.
 */
export async function redirectIfSignedIn(returnTo?: string): Promise<void> {
  const session = await getSession().catch(() => null);
  if (session === null) return;

  redirect(returnTo === undefined ? defaultLanding(session) : landingPath(session, returnTo));
}
