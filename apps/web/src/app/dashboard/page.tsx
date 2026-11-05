import { redirect } from "next/navigation";
import { connection } from "next/server";

import { loadOrganisationsData } from "@/lib/admin/data";
import { getSession } from "@/lib/auth/session";

export const metadata = { title: "Overview" };

// The session guard must resolve before this page redirects.
export const instant = false;

export default async function DashboardPage() {
  // Blocking on the request is what produces per-request scripts with a nonce.
  await connection();
  // Layout and page render in parallel, so the guard must resolve here too.
  if ((await getSession()) === null) redirect("/login?returnTo=/dashboard");
  const { organisations } = await loadOrganisationsData();
  const first = organisations[0];
  redirect(first ? `/dashboard/${first.id}` : "/organizations/new");
}
