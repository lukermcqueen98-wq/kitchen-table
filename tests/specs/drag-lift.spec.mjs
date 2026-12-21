import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

test("digital table: a dragged card lifts off the table and follows the pointer, with no copy left where it was", async () => {
  const browser = await launchBrowser(); const a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test&dock`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", "60 Gamma Card"); await a.click("#joinBtn");  // (no basic lands: two of those would stack into one pile)
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  await a.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  const iid = await a.evaluate(() => { const c = ktPlay.me.zones.lib[0]; ktPlay.move(c.iid, "bf"); const b = ktPlay.me.zones.bf.find(x => x.iid === c.iid); b.x = 0.4; b.y = 0.3; ktPlay.changed(); return c.iid; });
  const card = a.locator(`#bf .card[data-iid="${iid}"]`); await expect(card).toBeVisible(); await a.waitForTimeout(900);  // (it has landed)
  const r = await card.boundingBox(), [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  await a.mouse.move(x, y); await a.mouse.down(); await a.mouse.move(x + 80, y + 40, { steps:6 });
  // The card itself is under the pointer, solid and upright; its old spot is empty
  await expect(card).toHaveCSS("visibility", "hidden");
  const g = a.locator(".card.ghost"); await expect(g).toHaveCount(1); await expect(g).toHaveCSS("opacity", "1");
  const gr = await g.boundingBox(); expect(Math.abs(gr.x - (r.x + 80))).toBeLessThan(3); expect(Math.abs(gr.y - (r.y + 40))).toBeLessThan(3);
  expect(await a.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".card:not(.ghost)"), [x, y])).toBe(false);
  // (the table redrawing mid-drag doesn't put it back)
  await a.evaluate(() => ktPlay.changed()); await a.waitForTimeout(200);
  await expect(a.locator(`#bf .card[data-iid="${iid}"]`)).toHaveCSS("visibility", "hidden");
  await a.mouse.up();
  await expect(a.locator(".card.ghost")).toHaveCount(0);
  await expect(a.locator(`#bf .card[data-iid="${iid}"]`)).toHaveCSS("visibility", "visible");
  await browser.close();
});
