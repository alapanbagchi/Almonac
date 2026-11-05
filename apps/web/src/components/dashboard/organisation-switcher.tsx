"use client";

import { PlusIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HOSPITAL_LOGO, type SessionOrganisation } from "@/lib/auth/session-view";

import { LogoTile } from "./logo-tile";

// Not a UUID, so this option can never collide with a real organisation.
const ADD_ORGANISATION = "__add_organisation";

export function OrganisationSwitcher({
  organisations,
  currentId,
  size = 40,
  canCreate = false,
}: {
  organisations: SessionOrganisation[];
  currentId: string;
  size?: number;
  canCreate?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const current = organisations.find((organisation) => organisation.id === currentId);
  // Keep the member on the same section when the organisation changes.
  const section = pathname.split("/").slice(3).join("/");

  return (
    <Select
      value={currentId}
      onValueChange={(value) => {
        if (!value) return;
        if (value === ADD_ORGANISATION) {
          router.push("/organizations/new");
          return;
        }
        router.push(`/dashboard/${value}${section ? `/${section}` : ""}`);
      }}
    >
      <SelectTrigger
        aria-label="Select organisation"
        showIndicator={false}
        className="h-auto w-full cursor-pointer justify-start gap-3 rounded-xl border-0 bg-transparent p-0 text-left transition-opacity hover:bg-transparent hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        <LogoTile src={HOSPITAL_LOGO} alt="" size={size} />
        <SelectValue className="min-w-0">
          {() => (
            <span className="block truncate text-[15px] leading-snug font-semibold text-foreground">
              {current?.name ?? "Select organisation"}
            </span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="bg-ink-raised">
        {organisations.map((organisation) => (
          <SelectItem key={organisation.id} value={organisation.id}>
            {organisation.name}
          </SelectItem>
        ))}
        {canCreate ? (
          <>
            <SelectSeparator />
            <SelectItem value={ADD_ORGANISATION}>
              <PlusIcon className="size-4" />
              Add organisation
            </SelectItem>
          </>
        ) : null}
      </SelectContent>
    </Select>
  );
}
