import { expect, test } from "@playwright/test";

// The visualiser runs a model of philo/'s rules. These tests hold it to the
// same expectations as philo/tests/check.py: deaths on time, no neighbours
// eating at once, meal counts met, nothing after a death.

type P = { n: number; die: number; eat: number; sleep: number; must?: number };
type R = { events: { t: number; id: number; act: string }[]; meals: number[]; death: { t: number; id: number } | null; end: number; full: boolean };
type Philo = { simulate(p: P, limit?: number): R; check(p: P, r: R): string[]; validate(p: P): string | null };

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
  (page as unknown as { errors: string[] }).errors = errors;
  await page.goto("demo/");
  await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
});
test.afterEach(async ({ page }) => { expect((page as unknown as { errors: string[] }).errors).toEqual([]); });

test("the classic cases die, or don't, as the evaluation expects", async ({ page }) => {
  const out = await page.evaluate(() => {
    const ph = (globalThis as unknown as { philo: Philo }).philo;
    const cases: [P, "dies" | "lives"][] = [
      [{ n: 1, die: 800, eat: 200, sleep: 200 }, "dies"],
      [{ n: 5, die: 800, eat: 200, sleep: 200 }, "lives"],
      [{ n: 5, die: 800, eat: 200, sleep: 200, must: 7 }, "lives"],
      [{ n: 4, die: 410, eat: 200, sleep: 200 }, "lives"],
      [{ n: 4, die: 310, eat: 200, sleep: 100 }, "dies"],
      [{ n: 2, die: 410, eat: 200, sleep: 200, must: 5 }, "lives"],
      [{ n: 200, die: 800, eat: 200, sleep: 200 }, "lives"],
    ];
    return cases.map(([p, want]) => {
      const r = ph.simulate(p, 10_000);
      const bad = ph.check(p, r);
      if ((want === "dies") !== !!r.death) bad.push(want === "dies" ? "nobody died" : `${r.death!.id} died at ${r.death!.t}`);
      if (p.must && !r.full) bad.push("did not finish eating");
      if (p.must && r.meals.some((m) => m < p.must!)) bad.push("someone ate too little");
      return `${p.n} ${p.die} ${p.eat} ${p.sleep}${p.must ? " " + p.must : ""}: ${bad.join("; ") || "ok"}`;
    });
  });
  expect(out.filter((l) => !l.endsWith(": ok"))).toEqual([]);
  const lone = await page.evaluate(() => (globalThis as unknown as { philo: Philo }).philo.simulate({ n: 1, die: 800, eat: 200, sleep: 200 }).death);
  expect(lone).toEqual({ t: 801, id: 1, act: "died" });
});

test("many random arguments never break the rules", async ({ page }) => {
  const bad = await page.evaluate(() => {
    const ph = (globalThis as unknown as { philo: Philo }).philo;
    let s = 7;
    const rnd = (a: number, b: number) => a + (((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * (b - a + 1) | 0);
    const out: string[] = [];
    for (let i = 0; i < 150; i++) {
      const p = { n: rnd(1, 12), die: rnd(50, 900), eat: rnd(10, 300), sleep: rnd(10, 300), must: rnd(0, 1) ? rnd(1, 6) : undefined };
      const r = ph.simulate(p, 4000);
      for (const b of ph.check(p, r)) out.push(`${JSON.stringify(p)}: ${b}`);
      const died = r.events.findIndex((e) => e.act === "died");
      if (died >= 0 && died !== r.events.length - 1) out.push(`${JSON.stringify(p)}: output after the death`);
    }
    return out;
  });
  expect(bad).toEqual([]);
});

test("bad arguments show an error like the program's", async ({ page }) => {
  await page.fill("#n", "0");
  await expect(page.locator("#error")).toContainText("Error");
  await page.fill("#n", "2147483648");
  await expect(page.locator("#error")).toContainText("Error");
  await page.fill("#n", "5");
  await expect(page.locator("#error")).toHaveText("");
});

test("a preset plays the run and shows the death on the table @mobile", async ({ page }) => {
  await page.getByRole("button", { name: "4 310 200 100" }).click();
  await expect(page.locator("#verdict")).toHaveText("Philosopher 1 dies at 311 ms.");
  await page.locator("#speed").fill("6");
  await expect(page.locator("#table [data-state=dead]")).toHaveCount(1, { timeout: 10_000 });
  await expect(page.locator("#log li.died")).toHaveText("311 1 died");
  await expect(page).toHaveURL(/#a=4,310,200,100$/);
});

test("scrubbing moves the table and the log @mobile", async ({ page }) => {
  await page.goto("demo/#a=5,800,200,200,7");
  await page.reload();
  await expect(page.locator("#verdict")).toContainText("Everyone ate 7 times");
  await page.evaluate(() => (globalThis as unknown as { philo: { seek(t: number): void } }).philo.seek(100));
  await expect(page.locator("#table [data-state=eating]")).toHaveCount(2);
  await expect(page.locator("#log li").last()).not.toContainText("died");
});

test("serves its version @mobile", async ({ page, request }) => {
  const v = await (await request.get("demo/version.json")).json();
  if (process.env.EXPECT_SHA) expect(v.sha).toBe(process.env.EXPECT_SHA);
  await expect(page.locator("[data-version]")).toHaveText(v.version);
});
