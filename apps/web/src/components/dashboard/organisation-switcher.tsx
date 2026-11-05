"use client";

import { usePathname, useRouter } from "next/navigation";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SessionOrganisation } from "@/lib/auth/session-view";

export function OrganisationSwitcher({
  organisations,
  currentId,
}: {
  organisations: SessionOrganisation[];
  currentId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  // Keep the member on the same section when the organisation changes.
  const section = pathname.split("/").slice(3).join("/");

  return (
    <Select
      value={currentId}
      onValueChange={(value) => {
        if (!value) return;
        router.push(`/dashboard/${value}${section ? `/${section}` : ""}`);
      }}
    >
      <SelectTrigger
        aria-label="Select organisation"
        className="w-full bg-ink-raised hover:bg-bark-raised/40"
      >
        <SelectValue>
          {(value: string | null) =>
            organisations.find((organisation) => organisation.id === value)?.name ??
            "Select organisation"
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="bg-ink-raised">
        {organisations.map((organisation) => (
          <SelectItem key={organisation.id} value={organisation.id}>
            {organisation.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
