import { expect, test } from "@playwright/test";

// The 3D table is an extra view: off by default, loaded on demand, drawing the
// same run (people, plates, forks), and the 2D table comes back when it is closed.

test("3D table draws the run and switches back to 2D @mobile", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("demo/#a=5,800,200,200");
  await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
  await expect(page.locator("#table3d")).toBeHidden();
  const before = await page.evaluate(() => [...document.scripts].some((s) => s.src.endsWith("table3d.js")));
  expect(before).toBe(false);

  await page.locator("[data-view3d]").click();
  await expect(page.locator("body")).toHaveAttribute("data-view", "3d");
  await expect(page.locator("#table3d")).toBeVisible();
  await expect(page.locator("#table")).toBeHidden();
  await page.evaluate(() => (globalThis as unknown as { philo: { seek(t: number): void } }).philo.seek(450));
  await page.waitForTimeout(800);
  // a drawn scene has many colours; a blank or failed canvas has one or two
  const png = await page.locator("#table3d").screenshot();
  const colours = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d")!; x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4 * 7) seen.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4);
    return seen.size;
  }, png.toString("base64"));
  expect(colours).toBeGreaterThan(40);

  await page.locator("[data-view3d]").click();
  await expect(page.locator("body")).toHaveAttribute("data-view", "2d");
  await expect(page.locator("#table")).toBeVisible();
  expect(errors).toEqual([]);
});
