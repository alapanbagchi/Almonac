"use client";

import * as React from "react";

import { Menu01 } from "@/components/animate-ui/icons/hugeicons/menu-01";
import { ProfileDropdown } from "@/components/spectrumui/profiledropdown";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  type SessionHospital,
  type SessionOrganisation,
  type SessionUser,
} from "@/lib/auth/session-view";

import { DashboardNav } from "./dashboard-nav";
import { HospitalSwitcher } from "./hospital-switcher";
import { OrganisationSwitcher } from "./organisation-switcher";

export function DashboardSidebar({
  hospitals,
  organisations,
  organisationId,
  canManagePlatform,
  user,
}: {
  hospitals: SessionHospital[];
  organisations: SessionOrganisation[];
  organisationId: string;
  canManagePlatform: boolean;
  user: SessionUser;
}) {
  const [open, setOpen] = React.useState(false);
  const [currentId, setCurrentId] = React.useState(hospitals[0]?.id ?? "");
  const currentHospitalId =
    hospitals.find((hospital) => hospital.id === currentId)?.id ?? hospitals[0]?.id ?? "";

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-4 lg:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger
            render={
              <button
                type="button"
                aria-label="Open navigation"
                className="rounded-lg p-2 text-moss-bright outline-none transition-colors hover:bg-bark/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            }
          >
            <Menu01 size={20} />
          </SheetTrigger>
          <SheetContent side="left" className="gap-0 border-border bg-ink-deep p-4">
            <SheetTitle className="sr-only">Dashboard navigation</SheetTitle>
            <div className="pr-10">
              <OrganisationSwitcher
                organisations={organisations}
                currentId={organisationId}
                canCreate={canManagePlatform}
                size={40}
              />
            </div>
            {hospitals.length > 0 ? (
              <div className="mt-4">
                <HospitalSwitcher
                  hospitals={hospitals}
                  currentId={currentHospitalId}
                  onSelect={setCurrentId}
                />
              </div>
            ) : null}
            <div className="mt-6">
              <DashboardNav
                organisationId={organisationId}
                canManagePlatform={canManagePlatform}
                onNavigate={() => setOpen(false)}
              />
            </div>
            <div className="mt-auto pt-4">
              <ProfileDropdown
                name={user.name}
                designation={user.designation}
                imageSrc={user.avatar}
                organisationId={organisationId}
                onNavigate={() => setOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
        <div className="min-w-0 flex-1">
          <OrganisationSwitcher
            organisations={organisations}
            currentId={organisationId}
            canCreate={canManagePlatform}
            size={32}
          />
        </div>
      </header>
      <aside className="sticky top-0 hidden h-svh w-72 shrink-0 flex-col border-r border-border bg-ink-deep p-4 lg:flex">
        <OrganisationSwitcher
          organisations={organisations}
          currentId={organisationId}
          canCreate={canManagePlatform}
          size={44}
        />
        {hospitals.length > 0 ? (
          <div className="mt-4">
            <HospitalSwitcher
              hospitals={hospitals}
              currentId={currentHospitalId}
              onSelect={setCurrentId}
            />
          </div>
        ) : null}
        <div className="mt-6">
          <DashboardNav
            organisationId={organisationId}
            canManagePlatform={canManagePlatform}
          />
        </div>
        <div className="mt-auto pt-4">
          <ProfileDropdown
            name={user.name}
            designation={user.designation}
            imageSrc={user.avatar}
            organisationId={organisationId}
          />
        </div>
      </aside>
    </>
  );
}
