import { connection } from "next/server";

import { BreakGlassView } from "./_components/break-glass-view";

export const metadata = { title: "Break Glass" };

// The session guard must resolve before this page renders.
export const instant = false;

export default async function BreakGlassPage({
  params,
  searchParams,
}: {
  params: Promise<{ organisationId: string }>;
  searchParams: Promise<{ stepUp?: string }>;
}) {
  // Blocking on the request is what produces per-request scripts with a nonce.
  await connection();
  const { organisationId } = await params;
  const { stepUp } = await searchParams;
  return <BreakGlassView organisationId={organisationId} stepUp={stepUp} />;
}
