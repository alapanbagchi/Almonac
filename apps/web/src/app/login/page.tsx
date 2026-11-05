import type { Metadata } from "next";
import { connection } from "next/server";

import { SignInForm } from "@/components/auth/sign-in-form";
import { loginErrorMessage } from "@/lib/auth/login-error";
import { redirectIfSignedIn } from "@/lib/auth/redirect-if-signed-in";
import { normaliseReturnTo } from "@/lib/auth/return-to";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Almonac.",
};

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// The sign-in screen must render per request so its scripts carry the CSP
// nonce. See src/proxy.ts.
export const instant = false;

export default async function LoginPage({ searchParams }: LoginPageProps) {
  // Blocking on the request is what produces per-request scripts with a nonce.
  await connection();

  const params = await searchParams;
  const returnTo = safeReturnTo(params.returnTo);
  await redirectIfSignedIn(returnTo);

  return (
    <SignInForm
      returnTo={returnTo}
      message={loginErrorMessage(params.error)}
      verified={params.verified === "1"}
    />
  );
}

function safeReturnTo(value: string | string[] | undefined): string {
  try {
    return normaliseReturnTo(typeof value === "string" ? value : undefined, "/dashboard");
  } catch {
    return "/dashboard";
  }
}
