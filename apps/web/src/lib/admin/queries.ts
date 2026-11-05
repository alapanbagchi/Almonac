"use client";

import { queryOptions } from "@tanstack/react-query";

import {
  getAuditLog,
  getBreakGlass,
  getFacilities,
  getOrganisations,
  getSuperadmins,
  getUsers,
} from "./actions";
import { unwrapAction } from "./result";

export const adminKeys = {
  all: ["admin"] as const,
  organisations: () => [...adminKeys.all, "organisations"] as const,
  facilities: (organisationId: string) =>
    [...adminKeys.all, "facilities", organisationId] as const,
  users: (organisationId: string) =>
    [...adminKeys.all, "users", organisationId] as const,
  audit: (organisationId: string, cursor: string | undefined) =>
    [...adminKeys.all, "audit", organisationId, cursor ?? null] as const,
  breakGlass: () => [...adminKeys.all, "break-glass"] as const,
  superadmins: (organisationId: string) =>
    [...adminKeys.all, "superadmins", organisationId] as const,
};

export const organisationsQuery = () =>
  queryOptions({
    queryKey: adminKeys.organisations(),
    queryFn: () => unwrapAction(getOrganisations()),
  });

export const facilitiesQuery = (organisationId: string) =>
  queryOptions({
    queryKey: adminKeys.facilities(organisationId),
    queryFn: () => unwrapAction(getFacilities(organisationId)),
  });

export const usersQuery = (organisationId: string) =>
  queryOptions({
    queryKey: adminKeys.users(organisationId),
    queryFn: () => unwrapAction(getUsers(organisationId)),
  });

export const auditQuery = (organisationId: string, cursor: string | undefined) =>
  queryOptions({
    queryKey: adminKeys.audit(organisationId, cursor),
    queryFn: () => unwrapAction(getAuditLog(organisationId, cursor)),
  });

export const superadminsQuery = (organisationId: string) =>
  queryOptions({
    queryKey: adminKeys.superadmins(organisationId),
    queryFn: () => unwrapAction(getSuperadmins(organisationId)),
  });

export const breakGlassQuery = () =>
  queryOptions({
    queryKey: adminKeys.breakGlass(),
    queryFn: () => unwrapAction(getBreakGlass()),
  });