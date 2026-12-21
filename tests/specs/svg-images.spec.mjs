import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

// Pictures written straight into the page (the gold pointer, the "Searching" badge's magnifying glass...) must load:
// a bare "#" (as in a colour) cuts the picture short and the browser quietly shows nothing instead
test("the pictures written into the pages (the custom pointer and the rest) all load", async ({ page }) => {
  const urls = ["play.html", "index.html"].flatMap(f => [...readFileSync(new URL(`../../${f}`, import.meta.url), "utf8")
    .matchAll(/url\("(data:image\/svg\+xml,[^"]+)"\)/g)].map(m => [f, m[1]]));
  expect(urls.length).toBeGreaterThan(1);
  await page.setContent("<p>x</p>");
  for (const [f, u] of urls) {
    const ok = await page.evaluate(u => new Promise(r => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = u; }), u);
    expect(ok, `${f}: ${u.slice(0, 120)}`).toBe(true);
  }
});
