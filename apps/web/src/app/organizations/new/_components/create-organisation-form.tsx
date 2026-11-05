"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Home03 } from "@/components/animate-ui/icons/hugeicons/home-03";
import {
  LeadingInput,
  SubmitAction,
  leadingInputClass,
} from "@/components/auth/form-parts";
import { FormError } from "@/components/form/form-error";
import { useShake } from "@/components/motion/use-shake";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { createFirstOrganisation, createOrganisation } from "@/lib/admin/actions";
import { useActionMutation, useAdminMutation } from "@/lib/admin/mutations";
import { actionErrorMessage, AdminActionError } from "@/lib/admin/result";

/** Lowercase, dash-separated workspace address; the form never asks for it. */
function organisationSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
  // Non-Latin names still need a unique address.
  return slug || `organisation-${Math.random().toString(36).slice(2, 10)}`;
}

function messageFor(error: unknown): string {
  if (error instanceof AdminActionError && error.code === "CONFLICT") {
    return "An organisation with this name already exists.";
  }
  return actionErrorMessage(error, "The organisation could not be created.");
}

/** One form for the first organisation and for additional ones. */
export function CreateOrganisationForm({ first }: { first: boolean }) {
  const router = useRouter();
  const { ref: formRef, shake } = useShake<HTMLFormElement>();
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const createFirst = useActionMutation(createFirstOrganisation);
  const createAdditional = useAdminMutation(createOrganisation);
  const create = first ? createFirst : createAdditional;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter an organisation name.");
      shake();
      return;
    }

    setError(null);
    create.mutate(
      { name: trimmed, slug: organisationSlug(trimmed) },
      {
        onSuccess: (organisation) => {
          // Always land on the organisation that was just created.
          router.push(`/dashboard/${organisation.id}${first ? "" : "/organizations"}`);
        },
        onError: (failure) => {
          setError(messageFor(failure));
          shake();
        },
      },
    );
  }

  return (
    <form ref={formRef} className="flex flex-col gap-6" onSubmit={submit}>
      <FormError message={error} />
      <Field>
        <FieldLabel htmlFor="organisation-name">Organisation name</FieldLabel>
        <LeadingInput icon={<Home03 size={18} />}>
          <Input
            id="organisation-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="organization"
            placeholder="Riverside Health"
            maxLength={200}
            required
            className={leadingInputClass}
          />
        </LeadingInput>
      </Field>

      <SubmitAction
        pending={create.isPending}
        label="Create organisation"
        pendingLabel="Creating organisation"
      />
      {first ? null : (
        <p className="text-center text-sm text-moss-bright">
          <Link
            href="/dashboard"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            Cancel
          </Link>
        </p>
      )}
    </form>
  );
}
