import { describe, expect, test } from "bun:test";

import type { AuthSession } from "./api";
import { defaultLanding, landingPath } from "./landing";

const base: AuthSession = {
  user: { id: "u1", email: "doctor@example.test", displayName: "Dev Doctor" },
  memberships: [],
  permissions: [],
};

const membership = {
  id: "m1",
  organisationId: "o1",
  organisationName: "Almonac",
  hospitalId: "h1",
  hospitalName: "Riverside General",
  startsAt: "2026-01-01T00:00:00.000Z",
  endsAt: null,
  roles: ["clinician"],
};

describe("defaultLanding", () => {
  test("sends a member to the dashboard", () => {
    expect(defaultLanding({ ...base, memberships: [membership] })).toBe("/dashboard");
  });

  test("sends a first-time member to organisation creation", () => {
    expect(defaultLanding(base)).toBe("/organizations/new");
  });

  test("keeps a platform administrator on the dashboard", () => {
    expect(defaultLanding({ ...base, permissions: ["platform.manage"] })).toBe("/dashboard");
  });
});

describe("landingPath", () => {
  const member = { ...base, memberships: [membership] };

  test("keeps an internal deep link", () => {
    expect(landingPath(member, "/dashboard/audit-log")).toBe("/dashboard/audit-log");
  });

  test("falls back when the target is an authentication screen", () => {
    for (const target of [
      "/login",
      "/login?returnTo=/dashboard",
      "/signup",
      "/signup?invite=1",
      "/signup/check-email",
      "/verify-email#token=abc",
      "/login%3FreturnTo=/dashboard",
      "/login/",
      "/%2573ignup",
    ]) {
      expect(landingPath(member, target)).toBe("/dashboard");
    }
  });

  test("sends a first-time member to onboarding instead of the dashboard", () => {
    expect(landingPath(base, "/dashboard")).toBe("/organizations/new");
    expect(landingPath(base, "/dashboard/hospitals")).toBe("/organizations/new");
    expect(landingPath(base, "/dashboard/")).toBe("/organizations/new");
    expect(landingPath(base, "/%2564ashboard")).toBe("/organizations/new");
  });

  test("keeps an explicit onboarding target for a first-time member", () => {
    expect(landingPath(base, "/organizations/new")).toBe("/organizations/new");
  });
});
