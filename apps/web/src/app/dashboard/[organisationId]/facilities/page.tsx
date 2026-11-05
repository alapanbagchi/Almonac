import { connection } from "next/server";

import { FacilitiesView } from "./_components/facilities-view";

export const metadata = { title: "Facilities" };

// The session guard must resolve before this page renders.
export const instant = false;

export default async function FacilitiesPage({
  params,
}: {
  params: Promise<{ organisationId: string }>;
}) {
  // Blocking on the request is what produces per-request scripts with a nonce.
  await connection();
  const { organisationId } = await params;
  return <FacilitiesView organisationId={organisationId} />;
}
