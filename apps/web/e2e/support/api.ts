import { ORG_ID } from "./ids";

/**
 * Test double for the authentication and administration APIs. It lets the
 * browser suite exercise the BFF, pages and cookies without a live database or
 * identity provider.
 */
const PORT = 3101;
const TOKEN = "A".repeat(43);
const HOSPITAL_ADMIN_TOKEN = "D".repeat(43);
const UNAVAILABLE_TOKEN = "C".repeat(43);
const STEP_UP_TOKEN = "E".repeat(43);
const FRESH_TOKEN = "F".repeat(43);
const GRANT_ID = "00000000-0000-4000-8000-000000000007";

interface Attempt {
  returnTo: string;
  stepUp: boolean;
  fresh: boolean;
}

let onboarded = false;

/** Login attempts in flight, keyed by state, so parallel tests do not collide. */
const attempts = new Map<string, Attempt>();

const HOSPITAL_ID = "00000000-0000-4000-8000-000000000004";
const MEMBERSHIP_ID = "00000000-0000-4000-8000-000000000002";
const ROLE_ID = "00000000-0000-4000-8000-000000000005";

const grants: Record<string, unknown>[] = [];

const superadmins: {
  membershipId: string;
  userId: string;
  email: string;
  displayName: string;
  grantedAt: string;
}[] = [
  {
    membershipId: MEMBERSHIP_ID,
    userId: "00000000-0000-4000-8000-000000000001",
    email: "doctor@example.test",
    displayName: "Dev Doctor",
    grantedAt: "2026-01-01T00:00:00.000Z",
  },
];

const SESSION = {
  user: { id: "00000000-0000-4000-8000-000000000001", email: "doctor@example.test", displayName: "Dev Doctor" },
  memberships: [
    {
      id: MEMBERSHIP_ID,
      organisationId: ORG_ID,
      organisationName: "Almonac",
      hospitalId: HOSPITAL_ID,
      hospitalName: "Riverside General",
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: null,
      roles: ["clinician"],
    },
    {
      // Organisation-wide authority for the admin screens; the hospital membership keeps clinical scope.
      id: "00000000-0000-4000-8000-000000000005",
      organisationId: ORG_ID,
      organisationName: "Almonac",
      hospitalId: null,
      hospitalName: null,
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: null,
      roles: ["org_admin"],
    },
  ],
  permissions: [
    "clinical.read",
    "organisation.manage",
    "hospital.manage",
    "membership.manage",
    "audit.read",
    "break_glass.request",
  ],
};

const FRESH_SESSION = {
  user: SESSION.user,
  memberships: [],
  permissions: [],
};

const HOSPITAL_ADMIN_SESSION = {
  ...SESSION,
  memberships: SESSION.memberships.filter((membership) => membership.hospitalId !== null),
  permissions: ["clinical.read", "membership.manage"],
};

type OrganisationState = {
  id: string;
  zitadelOrgId: string | null;
  name: string;
  slug: string;
  status: string;
  provisionedAt: string | null;
  createdAt: string;
};

const organisations: OrganisationState[] = [
  {
    id: ORG_ID,
    zitadelOrgId: "zitadel-org-1",
    name: "Almonac",
    slug: "almonac",
    status: "active",
    provisionedAt: "2026-01-02T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

const hospital = {
  id: HOSPITAL_ID,
  organisationId: ORG_ID,
  name: "Riverside General",
  slug: "riverside-general",
  timezone: "UTC",
  status: "active",
  primaryDomainId: null,
  createdAt: "2026-01-02T00:00:00.000Z",
};

const membership = {
  id: MEMBERSHIP_ID,
  userId: "00000000-0000-4000-8000-000000000001",
  email: "doctor@example.test",
  displayName: "Dev Doctor",
  organisationId: ORG_ID,
  hospitalId: HOSPITAL_ID,
  status: "active",
  acceptedAt: "2026-01-02T00:00:00.000Z",
  endsAt: null,
  roles: ["clinician"],
};

const role = {
  id: ROLE_ID,
  key: "clinician",
  name: "Clinician",
  scope: "hospital",
  permissions: ["clinical.read", "clinical.write"],
};

const invitation = {
  id: "00000000-0000-4000-8000-000000000006",
  email: SESSION.user.email,
  organisationId: ORG_ID,
  hospitalId: HOSPITAL_ID,
  kind: "existing_user",
  zitadelSub: "zitadel-user-1",
  status: "accepted",
  expiresAt: "2026-01-09T00:00:00.000Z",
  createdAt: "2026-01-02T00:00:00.000Z",
  acceptedAt: "2026-01-03T00:00:00.000Z",
  acceptedByUserId: SESSION.user.id,
  invitedBy: SESSION.user.id,
  roleIds: [ROLE_ID],
};

const auditEntry = {
  id: "1",
  occurredAt: "2026-01-03T00:00:00.000Z",
  actorType: "user",
  actorUserId: SESSION.user.id,
  sessionId: null,
  organisationId: ORG_ID,
  hospitalId: null,
  eventType: "auth.login",
  outcome: "success",
  targetType: null,
  targetId: null,
  requestId: "test-request",
  reasonCode: null,
  metadata: {},
};

function json(status: number, body: unknown): Response {
  return Response.json(body, { status });
}

function failure(status: number, code: string): Response {
  return json(status, { error: { code, message: "Request failed.", requestId: "test" } });
}

function page<T>(items: T[]) {
  return json(200, { items, nextOffset: null });
}

function authorised(request: Request): boolean {
  const authorization = request.headers.get("authorization");
  return (
    authorization === `Bearer ${TOKEN}` ||
    authorization === `Bearer ${HOSPITAL_ADMIN_TOKEN}` ||
    authorization === `Bearer ${STEP_UP_TOKEN}` ||
    authorization === `Bearer ${FRESH_TOKEN}`
  );
}

Bun.serve({
  port: PORT,
  async fetch(request) {
    const { pathname } = new URL(request.url);

    if (pathname === "/health") return new Response("ok");
    if (pathname === "/v1/auth/session") {
      const authorization = request.headers.get("authorization");
      if (authorization === `Bearer ${UNAVAILABLE_TOKEN}`) return failure(503, "AUTH_UNAVAILABLE");
      if (authorization === `Bearer ${HOSPITAL_ADMIN_TOKEN}`) {
        return json(200, HOSPITAL_ADMIN_SESSION);
      }
      if (authorization === `Bearer ${FRESH_TOKEN}`) {
        return json(200, onboarded ? SESSION : FRESH_SESSION);
      }
      return authorization === `Bearer ${TOKEN}` || authorization === `Bearer ${STEP_UP_TOKEN}`
        ? json(200, SESSION)
        : failure(401, "AUTH_FAILED");
    }
    if (pathname === "/v1/auth/logout") {
      return json(200, { endSessionUrl: `http://localhost:${PORT}/oidc/end-session` });
    }
    if (pathname === "/oidc/end-session") {
      return new Response(null, {
        status: 303,
        headers: { location: "http://localhost:3100/login" },
      });
    }

    if (pathname.startsWith("/v1/admin/")) {
      if (!authorised(request)) return failure(401, "AUTH_FAILED");
      const path = pathname.slice("/v1/admin/".length);

      if (path === "organisations" && request.method === "GET") return page(organisations);
      if (path === "organisations" && request.method === "POST") {
        const body: unknown = await request.json();
        const name =
          typeof body === "object" && body !== null && "name" in body && typeof body.name === "string"
            ? body.name
            : "New organisation";
        const slug =
          typeof body === "object" && body !== null && "slug" in body && typeof body.slug === "string"
            ? body.slug
            : "new-organisation";
        const created = {
          ...organisations[0]!,
          id: "00000000-0000-4000-8000-000000000099",
          zitadelOrgId: null,
          name,
          slug,
          status: "pending",
          provisionedAt: null,
        };
        organisations.push(created);
        return json(201, created);
      }
      if (path === `organisations/${ORG_ID}`) return json(200, organisations[0]);
      if (path === `organisations/${ORG_ID}/hospitals`) {
        return request.method === "GET" ? page([hospital]) : failure(404, "NOT_FOUND");
      }
      if (path === `organisations/${ORG_ID}/memberships`) return page([membership]);
      if (path === `organisations/${ORG_ID}/roles`) return page([role]);
      if (path === `organisations/${ORG_ID}/invitations`) return page([]);
      if (path === `organisations/${ORG_ID}/audit`) {
        return json(200, { entries: [auditEntry], nextCursor: null });
      }
      if (path === `hospitals/${HOSPITAL_ID}/domains`) return page([]);
      if (path === "invitations/accept" && request.method === "POST") {
        return json(200, invitation);
      }
      if (path === `organisations/${ORG_ID}/superadmins` && request.method === "GET") {
        return page(superadmins);
      }
      if (path === `organisations/${ORG_ID}/superadmins` && request.method === "POST") {
        const body: unknown = await request.json();
        const email =
          typeof body === "object" && body !== null && "email" in body && typeof body.email === "string"
            ? body.email
            : "";
        if (!superadmins.some((item) => item.email === email)) {
          superadmins.push({
            membershipId: "00000000-0000-4000-8000-000000000097",
            userId: "00000000-0000-4000-8000-000000000098",
            email,
            displayName: "New Operator",
            grantedAt: new Date().toISOString(),
          });
        }
        return json(200, { ok: true });
      }
      if (/^organisations\/[0-9a-f-]{36}\/superadmins\/[0-9a-f-]{36}\/revoke$/.test(path)) {
        return json(200, { ok: true });
      }
      return failure(404, "NOT_FOUND");
    }

    if (pathname.startsWith("/v1/break-glass/")) {
      if (!authorised(request)) return failure(401, "AUTH_FAILED");
      const path = pathname.slice("/v1/break-glass/".length);

      if (path === "grants" && request.method === "GET") return page(grants);
      if (path === "grants" && request.method === "POST") {
        if (request.headers.get("authorization") !== `Bearer ${STEP_UP_TOKEN}`) {
          return failure(403, "STEP_UP_REQUIRED");
        }
        const body: unknown = await request.json();
        const reason =
          typeof body === "object" && body !== null && "reason" in body && typeof body.reason === "string"
            ? body.reason
            : "Emergency access";
        const grant = {
          id: GRANT_ID,
          organisationId: ORG_ID,
          hospitalId: HOSPITAL_ID,
          userId: SESSION.user.id,
          approvedBy: null,
          approvalMode: "emergency",
          reason,
          accessLevel: "read_only",
          status: "active",
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 3_600_000).toISOString(),
          approvedAt: new Date().toISOString(),
          activatedAt: new Date().toISOString(),
          revokedAt: null,
          expiredAt: null,
          createdAt: new Date().toISOString(),
        };
        grants.push(grant);
        return json(201, grant);
      }

      const match = /^grants\/([0-9a-f-]{36})\/(activate|revoke|review)$/.exec(path);
      const grant = match === null ? undefined : grants.find((item) => item.id === match[1]);
      if (match === null || grant === undefined) return failure(404, "NOT_FOUND");

      if (match[2] === "review") {
        return json(201, {
          id: "00000000-0000-4000-8000-000000000008",
          grantId: grant.id,
          reviewerId: SESSION.user.id,
          reviewedAt: new Date().toISOString(),
          decision: "upheld",
          notes: null,
        });
      }
      if (match[2] === "revoke") {
        grant.status = "revoked";
        grant.revokedAt = new Date().toISOString();
      } else {
        grant.status = "active";
        grant.activatedAt = new Date().toISOString();
      }
      return json(200, grant);
    }

    if (request.method !== "POST") return failure(404, "NOT_FOUND");

    if (pathname === "/v1/auth/register") {
      const body: unknown = await request.json();
      const email =
        typeof body === "object" && body !== null && "email" in body && typeof body.email === "string"
          ? body.email
          : "";
      if (email === "taken@example.test") return failure(409, "CONFLICT");
      return json(202, { status: "verification_sent" });
    }

    if (pathname === "/v1/auth/verify-email") {
      const body: unknown = await request.json();
      const token =
        typeof body === "object" && body !== null && "token" in body && typeof body.token === "string"
          ? body.token
          : "";
      if (token.startsWith("X")) return failure(422, "EMAIL_VERIFICATION_INVALID");
      return json(200, { status: "verified" });
    }

    if (pathname === "/v1/auth/password-login") {
      const body: unknown = await request.json();
      const returnTo =
        typeof body === "object" && body !== null && "returnTo" in body && typeof body.returnTo === "string"
          ? body.returnTo
          : "/dashboard";
      const email =
        typeof body === "object" && body !== null && "email" in body && typeof body.email === "string"
          ? body.email
          : "";
      if (email === "nobody@example.test") return failure(401, "AUTH_FAILED");
      const state = crypto.randomUUID().replaceAll("-", "").padEnd(43, "x");
      // A sign-in headed for onboarding is a brand new account with no memberships yet.
      attempts.set(state, {
        returnTo,
        stepUp: false,
        fresh: returnTo === "/organizations/new",
      });
      return json(200, {
        callbackUrl: `http://localhost:3100/api/auth/callback?code=test-code&state=${state}`,
      });
    }

    if (pathname === "/v1/onboarding/organisation") {
      if (!authorised(request)) return failure(401, "AUTH_REQUIRED");
      const body: unknown = await request.json();
      const name =
        typeof body === "object" && body !== null && "name" in body && typeof body.name === "string"
          ? body.name
          : "New organisation";
      const slug =
        typeof body === "object" && body !== null && "slug" in body && typeof body.slug === "string"
          ? body.slug
          : "new-organisation";
      onboarded = true;
      return json(201, { id: ORG_ID, name, slug, status: "active" });
    }

    if (pathname === "/v1/auth/step-up") {
      if (!authorised(request)) return failure(401, "AUTH_FAILED");
      const body: unknown = await request.json();
      const password =
        typeof body === "object" && body !== null && "password" in body && typeof body.password === "string"
          ? body.password
          : "";
      if (password !== "LocalPassword1!") return failure(401, "AUTH_FAILED");
      const returnTo =
        typeof body === "object" && body !== null && "returnTo" in body && typeof body.returnTo === "string"
          ? body.returnTo
          : "/dashboard";
      const state = crypto.randomUUID().replaceAll("-", "").padEnd(43, "x");
      attempts.set(state, { returnTo, stepUp: true, fresh: false });
      return json(200, {
        callbackUrl: `http://localhost:3100/api/auth/callback?code=test-code&state=${state}`,
      });
    }

    if (pathname === "/v1/auth/invitation-registration") {
      const body: unknown = await request.json();
      const token =
        typeof body === "object" && body !== null && "token" in body && typeof body.token === "string"
          ? body.token
          : "";
      if (token.startsWith("X")) return failure(409, "INVITATION_UNAVAILABLE");
      const state = crypto.randomUUID().replaceAll("-", "").padEnd(43, "x");
      attempts.set(state, { returnTo: "/dashboard", stepUp: false, fresh: false });
      return json(200, {
        callbackUrl: `http://localhost:3100/api/auth/callback?code=test-code&state=${state}`,
      });
    }

    if (pathname === "/v1/auth/callback") {
      const body: unknown = await request.json();
      const state =
        typeof body === "object" && body !== null && "state" in body && typeof body.state === "string"
          ? body.state
          : "";
      const attempt = attempts.get(state);
      const valid =
        typeof body === "object" &&
        body !== null &&
        "code" in body &&
        body.code === "test-code" &&
        attempt !== undefined &&
        (!attempt.stepUp || authorised(request));
      if (!valid || attempt === undefined) return failure(401, "AUTH_FAILED");
      attempts.delete(state);
      return json(200, {
        token: attempt.stepUp ? STEP_UP_TOKEN : attempt.fresh ? FRESH_TOKEN : TOKEN,
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        returnTo: attempt.returnTo,
      });
    }

    return failure(404, "NOT_FOUND");
  },
});

console.log(`test API listening on ${PORT}`);
