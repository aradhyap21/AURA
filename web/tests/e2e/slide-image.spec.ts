import { expect, test } from "@playwright/test";

// In http mode Source.imageUrl is relative to the API origin; resolveApiUrl must make it load from the backend.
test("slide image loads (from the API origin in http mode)", async ({ page }, info) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.goto("/app");
  await page.getByRole("link", { name: /Operating Systems/ }).first().click();
  await page.getByRole("link", { name: /Paging & Virtual Memory/ }).first().click();
  const img = page.getByRole("img", { name: /^Slide:/ });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  if (info.project.name === "http") expect(await img.getAttribute("src")).toMatch(/^http:\/\/localhost:8000\/api\/sources\/.+\/image\?t=/);
});
