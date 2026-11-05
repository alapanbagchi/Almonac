import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import { loadOrganisationsData } from "@/lib/admin/data";
import { getSession } from "@/lib/auth/session";
import { toSessionHospitals, toSessionUser } from "@/lib/auth/session-view";

// The organisation shell must not render before the session is known.
export const instant = false;

export default async function OrganisationLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ organisationId: string }>;
}) {
  const { organisationId } = await params;
  const session = await getSession();
  if (session === null) redirect("/login?returnTo=/dashboard");

  const { organisations } = await loadOrganisationsData();
  const selected =
    organisations.find((organisation) => organisation.id === organisationId) ??
    organisations[0];
  // An unknown or stale address falls back to the member's first organisation.
  if (selected === undefined) redirect("/organizations/new");
  if (selected.id !== organisationId) redirect(`/dashboard/${selected.id}`);

  return (
    <div className="flex min-h-svh flex-col bg-background lg:flex-row">
      <DashboardSidebar
        hospitals={toSessionHospitals(session)}
        organisations={organisations.map(({ id, name }) => ({ id, name }))}
        organisationId={selected.id}
        canCreateOrganisation={session.permissions.includes("platform.manage")}
        user={toSessionUser(session)}
      />
      <main className="flex-1 px-6 py-10 lg:px-12">
        <div className="mx-auto w-full max-w-[760px]">{children}</div>
      </main>
    </div>
  );
}
