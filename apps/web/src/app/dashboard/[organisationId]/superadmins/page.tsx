import { connection } from "next/server";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";

import { SuperadminsView } from "./_components/superadmins-view";

export const metadata = { title: "Superadmins" };

// The session guard must resolve before this page renders.
export const instant = false;

export default async function SuperadminsPage({
  params,
}: {
  params: Promise<{ organisationId: string }>;
}) {
  await connection();
  const { organisationId } = await params;
  const session = await getSession();
  if (session === null) redirect("/login?returnTo=/dashboard");
  if (!session.permissions.includes("platform.manage")) {
    redirect(`/dashboard/${organisationId}`);
  }
  return <SuperadminsView />;
}
