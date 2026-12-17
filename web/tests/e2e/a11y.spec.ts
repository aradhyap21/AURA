import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.evaluate((t) => {
    localStorage.setItem("theme", t);
    document.documentElement.classList.toggle("dark", t === "dark");
  }, theme);
}

async function check(page: Page, name: string, theme: "light" | "dark") {
  await setTheme(page, theme);
  await page.waitForTimeout(300);
  // @axe-core/playwright types Page from its own playwright-core copy; the objects are the same at runtime.
  const { violations } = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]["page"] }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations, `${name} ${theme}: ${JSON.stringify(violations.map((v) => [v.id, v.nodes.map((n) => n.html.slice(0, 160))]))}`).toEqual([]);
}

async function overflow(page: Page, name: string, theme: "light" | "dark") {
  await setTheme(page, theme);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.waitForTimeout(200);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(w, `${name} ${theme} horizontal scroll`).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1280, height: 800 });
}

test("accessibility and no horizontal scroll on key pages", async ({ page }) => {
  const visit = async (name: string, thunk: () => Promise<void>) => {
    await thunk();
    for (const theme of ["light", "dark"] as const) {
      await check(page, name, theme);
      await overflow(page, name, theme);
    }
    await setTheme(page, "light");
  };

  await visit("landing", async () => { await page.goto("/"); await page.waitForLoadState("networkidle"); });
  await visit("login", async () => { await page.goto("/login"); await page.getByRole("button", { name: "Try the demo" }).waitFor(); });

  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL(/\/app/);
  await visit("subjects", async () => {
    await page.goto("/app");
    await page.getByRole("link", { name: /Operating Systems/ }).first().waitFor();
  });
  await visit("subject", async () => {
    await page.getByRole("link", { name: /Operating Systems/ }).first().click();
    await page.getByRole("link", { name: /Paging & Virtual Memory/ }).first().waitFor();
  });
  await visit("topic", async () => {
    await page.getByRole("link", { name: /Paging & Virtual Memory/ }).first().click();
    await page.getByRole("button", { name: "Take placement test" }).waitFor();
  });
  await visit("quiz", async () => {
    await page.getByRole("button", { name: "Take placement test" }).click();
    await page.getByRole("button", { name: "Check answer" }).waitFor();
  });
});
