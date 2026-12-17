import { expect, test } from "@playwright/test";

test("golden path: landing to plan, theme persists", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Upload your notes: it's free/ }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/app\/subjects\/new/);

  await page.goto("/app");
  await page.getByRole("link", { name: /Operating Systems/ }).first().click();
  await page.getByRole("link", { name: /Paging & Virtual Memory/ }).first().click();
  await expect(page.getByRole("region", { name: "Placement test" })).toBeVisible();
  await page.getByRole("button", { name: "Take placement test" }).click();

  await expect(page.getByRole("button", { name: "Check answer" })).toBeVisible();
  await page.keyboard.press("a");
  await page.keyboard.press("4");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /Next|See results|Finish/i }).first()).toBeVisible();

  await page.reload();
  await expect(page.getByText(/^2 \/ \d+$/)).toBeVisible();

  await page.getByRole("link", { name: /Leave quiz/ }).click();
  await page.goto(page.url().replace(/\/topics\/.*/, "/plan"));
  await page.getByRole("button", { name: "2 h" }).click();
  await page.getByRole("button", { name: "Build my plan" }).click();
  await expect(page.getByRole("list").locator("li").first()).toBeVisible();

  await page.getByRole("button", { name: /Switch to dark theme/ }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
