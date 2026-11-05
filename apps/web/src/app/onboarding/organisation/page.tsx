import { redirect } from "next/navigation";

// Kept so old links still land on the shared create screen.
export default function OnboardingPage() {
  redirect("/organizations/new");
}
