import type { AuthSession } from "./api";

const AUTH_SCREENS = ["/login", "/signup", "/verify-email"];

/** Where a member lands when no specific page is requested. */
export function defaultLanding(session: AuthSession): string {
  const needsOrganisation =
    session.memberships.length === 0 &&
    !session.permissions.includes("platform.manage");
  return needsOrganisation ? "/organizations/new" : "/dashboard";
}

/**
 * Honour a requested internal page unless it would send a signed-in member
 * back to an authentication screen or into a dashboard they cannot use yet.
 */
export function landingPath(session: AuthSession, returnTo: string): string {
  const fallback = defaultLanding(session);
  const path = route(returnTo);

  if (isAuthScreen(path)) return fallback;
  if (fallback === "/organizations/new" && isDashboard(path)) return fallback;
  return returnTo;
}

function isAuthScreen(path: string): boolean {
  return AUTH_SCREENS.includes(path) || path.startsWith("/signup/");
}

function isDashboard(path: string): boolean {
  return path === "/dashboard" || path.startsWith("/dashboard/");
}

/** Decode repeatedly so a double-encoded "?" cannot hide an authentication route. */
function route(target: string): string {
  let decoded = target;
  for (let depth = 0; depth < 4; depth += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      // A malformed escape is not a route we need to protect.
      break;
    }
  }

  const path = decoded.split(/[?#]/, 1)[0] ?? decoded;
  return path.replace(/\/+$/, "") || "/";
}
