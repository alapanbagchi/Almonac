"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";

import { FormError } from "@/components/form/form-error";
import { SubmitButton } from "@/components/form/submit-button";
import { useShake } from "@/components/motion/use-shake";
import { AdminPageHeader } from "@/components/admin/page-shell";
import { AdminError, AdminLoading } from "@/components/admin/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { grantSuperadmin, revokeSuperadmin } from "@/lib/admin/actions";
import { useAdminMutation } from "@/lib/admin/mutations";
import { superadminsQuery } from "@/lib/admin/queries";
import { actionErrorMessage, queryErrorMessage } from "@/lib/admin/result";

export function SuperadminsView({ organisationId }: { organisationId: string }) {
  const query = useQuery(superadminsQuery(organisationId));

  if (query.isPending) return <AdminLoading />;
  if (query.isError) {
    return (
      <AdminError
        message={queryErrorMessage(query.error, "The superadmin list could not be loaded.")}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <div>
      <AdminPageHeader
        title="Superadmins"
        description="Superadmins own this organisation and manage this list. Every change is audited."
      />
      <div className="mt-8 space-y-8">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-4 text-sm font-semibold text-foreground">Grant access</h2>
          <GrantForm organisationId={organisationId} />
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            Superadmins ({query.data.length})
          </h2>
          {query.data.length === 0 ? (
            <p className="text-sm text-moss-bright">No superadmins yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="bg-muted/40 text-xs text-moss-bright">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Person</th>
                    <th className="px-4 py-2.5 font-medium">Granted</th>
                    <th className="px-4 py-2.5 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.map((superadmin) => (
                    <tr key={superadmin.membershipId} className="border-t border-border/70">
                      <td className="px-4 py-3">
                        <p className="text-foreground">{superadmin.displayName}</p>
                        <p className="text-xs text-moss-bright">{superadmin.email}</p>
                      </td>
                      <td className="px-4 py-3 text-[13px]">
                        {new Date(superadmin.grantedAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <RemoveAction
                          organisationId={organisationId}
                          membershipId={superadmin.membershipId}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function GrantForm({ organisationId }: { organisationId: string }) {
  const { ref, shake } = useShake<HTMLFormElement>();
  const [error, setError] = React.useState<string | null>(null);
  const grant = useAdminMutation(grantSuperadmin);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setError(null);
    grant.mutate(
      {
        organisationId,
        email: String(form.get("email") ?? "").trim(),
        reason: String(form.get("reason") ?? "").trim(),
      },
      {
        onSuccess: () => formElement.reset(),
        onError: (failure) => {
          setError(actionErrorMessage(failure, "The role could not be granted."));
          shake();
        },
      },
    );
  }

  return (
    <form ref={ref} onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <FormError message={error} />
      <div className="space-y-1.5">
        <Label htmlFor="superadmin-email">Account email</Label>
        <Input
          id="superadmin-email"
          name="email"
          type="email"
          required
          maxLength={320}
          autoComplete="off"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="superadmin-reason">Reason</Label>
        <Input
          id="superadmin-reason"
          name="reason"
          required
          maxLength={500}
          placeholder="Recorded in the audit log"
        />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton disabled={grant.isPending}>
          {grant.isPending ? "Granting..." : "Grant superadmin"}
        </SubmitButton>
      </div>
    </form>
  );
}

function RemoveAction({
  organisationId,
  membershipId,
}: {
  organisationId: string;
  membershipId: string;
}) {
  const { ref, shake } = useShake<HTMLDivElement>();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const revoke = useAdminMutation(revokeSuperadmin);

  function submit() {
    setError(null);
    revoke.mutate(
      { organisationId, membershipId, reason: reason.trim() },
      {
        onSuccess: () => {
          setOpen(false);
          setReason("");
        },
        onError: (failure) => {
          setError(actionErrorMessage(failure, "The role could not be removed."));
          shake();
        },
      },
    );
  }

  if (!open) {
    return (
      <Button type="button" size="xs" variant="destructive" onClick={() => setOpen(true)}>
        Remove
      </Button>
    );
  }

  return (
    <div ref={ref} className="space-y-2">
      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Reason for the audit record"
          maxLength={500}
          className="h-8 w-56 text-xs"
        />
        <Button
          type="button"
          size="xs"
          disabled={revoke.isPending || reason.trim() === ""}
          onClick={submit}
        >
          {revoke.isPending ? "Removing..." : "Confirm remove"}
        </Button>
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={revoke.isPending}
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}