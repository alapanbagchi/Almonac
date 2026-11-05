import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Globe02 } from "@/components/animate-ui/icons/hugeicons/globe-02";
import { AuthShell } from "@/components/auth/form-parts";
import { getSession } from "@/lib/auth/session";
import { CreateOrganisationForm } from "./_components/create-organisation-form";

export const metadata: Metadata = {
  title: "Create organisation",
};

// The page reads the session to choose the first-organisation or admin path.
export const instant = false;

export default async function NewOrganisationPage() {
  const session = await getSession();
  if (session === null) redirect("/login?returnTo=/organizations/new");

  const first = session.memberships.length === 0;
  if (!first && !session.permissions.includes("platform.manage")) {
    redirect("/dashboard/organizations");
  }

  return (
    <AuthShell
      title={first ? "Create your first organisation" : "Create an organisation"}
      subtitle={
        first
          ? "An organisation owns your hospitals, staff and clinical settings."
          : "Add another organisation to your account. You can manage it alongside the others."
      }
      mark={
        <Globe02
          size={64}
          animate
          loop
          loopDelay={4}
          aria-hidden="true"
          focusable="false"
          className="text-parchment"
        />
      }
    >
      <CreateOrganisationForm first={first} />
    </AuthShell>
  );
}
