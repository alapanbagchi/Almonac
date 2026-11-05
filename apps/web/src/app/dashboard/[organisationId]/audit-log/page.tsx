import { connection } from "next/server";

import { AuditLogView } from "./_components/audit-log-view";

export const metadata = { title: "Audit Log" };

// The session guard must resolve before this page renders.
export const instant = false;

export default async function AuditLogPage({
  params,
  searchParams,
}: {
  params: Promise<{ organisationId: string }>;
  searchParams: Promise<{ before?: string }>;
}) {
  // Blocking on the request is what produces per-request scripts with a nonce.
  await connection();
  const { organisationId } = await params;
  const { before } = await searchParams;
  return <AuditLogView organisationId={organisationId} cursor={before} />;
}
