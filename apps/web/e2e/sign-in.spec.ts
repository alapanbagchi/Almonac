import { expect, test } from "@playwright/test";

import { ORG_ID } from "./support/ids";
import { signIn } from "./support/sign-in";

const STATE = "B".repeat(43);

test("signs in with a password, shows the member and signs out", async ({
  page,
  context,
}) => {
  await signIn(page);

  await expect(page.getByText("Dev Doctor")).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Select hospital" }),
  ).toBeVisible();

  const session = (await context.cookies()).find(
    (cookie) => cookie.name === "__Host-almonac_sid",
  );
  expect(session?.httpOnly).toBe(true);
  expect(session?.secure).toBe(true);
  expect(session?.sameSite).toBe("Lax");

  const chip = page.locator('[data-slot="profile-chip"]');
  const signOut = page.getByRole("button", { name: "Sign out" });
  await expect(async () => {
    if ((await chip.getAttribute("aria-expanded")) !== "true")
      await chip.click();
    await expect(signOut).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });
  await signOut.click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?returnTo=/);
});

test("sends a signed-in member away from the auth screens", async ({ page }) => {
  await signIn(page);

  // A return target that points back at sign-in must not loop.
  await page.goto("/login?returnTo=%2Flogin");
  await expect(page).toHaveURL(/\/dashboard\/[0-9a-f-]+$/);

  // A real deep link is kept.
  await page.goto(
    `/login?returnTo=${encodeURIComponent(`/dashboard/${ORG_ID}/organizations`)}`,
  );
  await expect(page).toHaveURL(new RegExp(`/dashboard/${ORG_ID}/organizations$`));

  await page.goto("/signup");
  await expect(page).toHaveURL(/\/dashboard\/[0-9a-f-]+$/);
});

test("renders sign-in when the session lookup fails", async ({ page, context }) => {
  await context.addCookies([
    {
      name: "__Host-almonac_sid",
      value: "C".repeat(43),
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
    },
  ]);

  await page.goto("/login");

  await expect(
    page.getByRole("heading", { name: "Sign in to Almonac" }),
  ).toBeVisible();
});

test.describe("narrow viewport", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("signs out from the navigation sheet", async ({ page, context }) => {
    await signIn(page);

    const sheet = page.getByRole("dialog", { name: "Dashboard navigation" });
    await expect(async () => {
      if (!(await sheet.isVisible())) {
        await page.getByRole("button", { name: "Open navigation" }).click();
      }
      await expect(sheet).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15_000 });

    const chip = sheet.locator('[data-slot="profile-chip"]');
    const signOut = sheet.getByRole("button", { name: "Sign out" });
    await expect(async () => {
      if ((await chip.getAttribute("aria-expanded")) !== "true")
        await chip.click();
      await expect(signOut).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15_000 });
    await signOut.click();
    await expect(page).toHaveURL(/\/login$/);
    expect(
      (await context.cookies()).some(
        (cookie) => cookie.name === "__Host-almonac_sid",
      ),
    ).toBe(false);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?returnTo=/);
  });
});

test("refuses a callback that was not started in this browser", async ({
  page,
}) => {
  await page.goto(`/api/auth/callback?code=test-code&state=${STATE}`);

  await expect(page).toHaveURL(/\/login\?error=expired/);
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "__Host-almonac_sid",
    ),
  ).toBe(false);
});

test("rejects a wrong password without revealing whether the account exists", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("nobody@example.test");
  await page.getByLabel("Password", { exact: true }).fill("LocalPassword1!");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByText(/email or password is not correct/i)).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
