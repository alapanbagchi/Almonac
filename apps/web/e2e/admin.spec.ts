import { expect, test } from "@playwright/test";

import { CREATED_ORG_ID, ORG_ID } from "./support/ids";
import { signIn } from "./support/sign-in";

test("shows organisations, staff and the audit log", async ({ page }) => {
  await signIn(page);

  await page.getByRole("link", { name: "Organizations", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/${ORG_ID}/organizations$`));
  await expect(page.getByRole("heading", { name: "Organizations" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Almonac" })).toBeVisible();
  await expect(page.getByText(/identity provisioned/)).toBeVisible();

  // The create test adds North Clinic in parallel; target the first organisation card.
  await page.getByRole("link", { name: "Staff and roles" }).first().click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/${ORG_ID}/users$`));
  const staff = page.getByRole("table");
  await expect(staff.getByText("Dev Doctor")).toBeVisible();
  await expect(staff.getByText("doctor@example.test")).toBeVisible();

  await page.getByRole("link", { name: "Audit Log" }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/${ORG_ID}/audit-log`));
  await expect(page.getByText("auth.login")).toBeVisible();
  await expect(page.getByText("test-request")).toBeVisible();
});

test("grants the superadmin role from the organisation screen", async ({ page }) => {
  await signIn(page);
  await page.goto(`/dashboard/${ORG_ID}/superadmins`);

  await expect(page.getByRole("heading", { name: "Superadmins", level: 1 })).toBeVisible();
  await page.getByLabel("Account email").fill("new-operator@example.test");
  await page.getByLabel("Reason").fill("Covers the operator rota.");
  await page.getByRole("button", { name: "Grant superadmin" }).click();

  await expect(page.getByText("new-operator@example.test")).toBeVisible();
});

test("creates an organisation through a server action", async ({ page }) => {
  await signIn(page);
  await page.goto(`/dashboard/${ORG_ID}/organizations`);
  await page.getByRole("link", { name: "Create organisation" }).click();
  await expect(page).toHaveURL(/\/organizations\/new$/);

  await page.getByLabel("Organisation name").fill("North Clinic");
  await page.getByRole("button", { name: "Create organisation" }).click();

  await expect(page).toHaveURL(new RegExp(`/dashboard/${CREATED_ORG_ID}/organizations$`));
  await expect(page.getByRole("heading", { name: "North Clinic" })).toBeVisible();

  // The sidebar brand is the organisation selector.
  const brand = page.getByRole("combobox", { name: "Select organisation" });
  await expect(brand).toContainText("North Clinic");
  await brand.click();
  await expect(page.getByRole("option", { name: "Add organisation" })).toBeVisible();
  await page.locator('[data-slot="select-item"]:visible').filter({ hasText: "Almonac" }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/${ORG_ID}/organizations$`));
  await expect(brand).toContainText("Almonac");

  await brand.click();
  await page.getByRole("option", { name: "Add organisation" }).click();
  await expect(page).toHaveURL(/\/organizations\/new$/);
});
