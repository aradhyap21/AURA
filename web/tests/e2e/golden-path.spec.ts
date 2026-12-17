import { expect, test } from "@playwright/test";

test("golden path: landing to plan, theme persists", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Upload your notes: it's free/ }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/app\/subjects\/new/);

  await page.goto("/app");
  const osCard = page.getByRole("link", { name: /Operating Systems/ }).first();
  await expect(osCard).toBeVisible();
  await osCard.click();
  await page.getByRole("link", { name: /Paging & Virtual Memory/ }).first().click();
  await expect(page.getByRole("region", { name: "Placement test" })).toBeVisible();
  await page.getByRole("button", { name: "Take placement test" }).click();

  await expect(page.getByRole("button", { name: "Check answer" })).toBeVisible();
  await page.keyboard.press("a");
  await page.keyboard.press("4");
  await page.keyboard.press("Enter");
  await expect(page.locator("[aria-live=polite]").getByText(/^(Correct|Not quite)$/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Next|See results|Finish/i }).first()).toBeVisible();

  // Placement is 4 questions in both the mock and the backend; the answered count survives a reload.
  await page.reload();
  await expect(page.getByText("2 / 4", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: /Leave quiz/ }).click();
  await page.goto(page.url().replace(/\/topics\/.*/, "/plan"));
  const picker = page.getByRole("region", { name: "How much time do you have?" });
  await picker.getByRole("button", { name: "2 h" }).click();
  await expect(picker.getByRole("button", { name: "2 h" })).toHaveAttribute("aria-pressed", "true");
  await picker.getByRole("button", { name: "Build my plan" }).click();
  await expect(page.getByRole("list", { name: "Plan steps" }).locator("li").first()).toBeVisible();

  await page.getByRole("button", { name: /Switch to dark theme/ }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
