"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ArrowDown01 } from "@/components/animate-ui/icons/hugeicons/arrow-down-01";
import { Clock01 } from "@/components/animate-ui/icons/hugeicons/clock-01";
import { Globe02 } from "@/components/animate-ui/icons/hugeicons/globe-02";
import { Home03 } from "@/components/animate-ui/icons/hugeicons/home-03";
import { Key01 } from "@/components/animate-ui/icons/hugeicons/key-01";
import { Location01 } from "@/components/animate-ui/icons/hugeicons/location-01";
import { Settings02 } from "@/components/animate-ui/icons/hugeicons/settings-02";
import { UserRound } from "@/components/animate-ui/icons/hugeicons/user-round";

type NavIcon = React.ComponentType<{
  size?: number;
  className?: string;
  animate?: boolean;
}>;

interface NavItem {
  path: string;
  label: string;
  icon: NavIcon;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const TOP_LEVEL: NavItem[] = [{ path: "", label: "Overview", icon: Home03 }];

const PLATFORM: NavGroup = {
  label: "Platform",
  items: [{ path: "/superadmins", label: "Superadmins", icon: UserRound }],
};

const GROUPS: NavGroup[] = [
  {
    label: "Manage",
    items: [
      { path: "/organizations", label: "Organizations", icon: Globe02 },
      { path: "/facilities", label: "Facilities", icon: Location01 },
      { path: "/users", label: "Users & Roles", icon: UserRound },
    ],
  },
  {
    label: "System",
    items: [
      { path: "/audit-log", label: "Audit Log", icon: Clock01 },
      { path: "/break-glass", label: "Break Glass", icon: Key01 },
      { path: "/settings", label: "Settings", icon: Settings02 },
    ],
  },
];

function navHref(organisationId: string, path: string): string {
  return `/dashboard/${organisationId}${path}`;
}

function NavLink({
  item,
  href,
  active,
  onNavigate,
}: {
  item: NavItem;
  href: string;
  active: boolean;
  onNavigate?: () => void;
}) {
  const [hovered, setHovered] = React.useState(false);
  const Icon = item.icon;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={
        active
          ? "flex items-center gap-3 rounded-lg bg-bark-raised/25 px-3 py-1.75 text-sm text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50"
          : "flex items-center gap-3 rounded-lg px-3 py-1.75 text-sm text-moss-bright outline-none transition-colors hover:bg-bark/20 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      }
    >
      <Icon size={18} animate={active || hovered} />
      <span>{item.label}</span>
    </Link>
  );
}

function NavGroupSection({
  group,
  organisationId,
  pathname,
  onNavigate,
}: {
  group: NavGroup;
  organisationId: string;
  pathname: string;
  onNavigate?: () => void;
}) {
  const containsActive = group.items.some(
    (item) => navHref(organisationId, item.path) === pathname,
  );
  const [open, setOpen] = React.useState(true);
  const [lastPathname, setLastPathname] = React.useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    if (containsActive) setOpen(true);
  }
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex w-full items-center justify-between rounded-lg px-3 py-1.75 text-[13px] font-semibold text-moss-bright outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50">
        {group.label}
        <span className={"transition-transform duration-300 " + (open ? "" : "-rotate-90")}>
          <ArrowDown01 size={16} animate={open} />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-0.5 space-y-0.5">
        {group.items.map((item) => {
          const href = navHref(organisationId, item.path);
          return (
            <NavLink
              key={href}
              item={item}
              href={href}
              active={href === pathname}
              onNavigate={onNavigate}
            />
          );
        })}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function DashboardNav({
  organisationId,
  canManagePlatform,
  onNavigate,
}: {
  organisationId: string;
  canManagePlatform: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const groups = canManagePlatform ? [...GROUPS, PLATFORM] : GROUPS;
  return (
    <nav aria-label="Dashboard" className="space-y-0.5">
      {TOP_LEVEL.map((item) => {
        const href = navHref(organisationId, item.path);
        return (
          <NavLink
            key={href}
            item={item}
            href={href}
            active={href === pathname}
            onNavigate={onNavigate}
          />
        );
      })}
      {groups.map((group) => (
        <div key={group.label} className="pt-2">
          <NavGroupSection
            group={group}
            organisationId={organisationId}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        </div>
      ))}
    </nav>
  );
}
