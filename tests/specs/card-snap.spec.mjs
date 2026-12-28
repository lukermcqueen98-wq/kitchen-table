import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

test("digital table: a card dropped next to another snaps beside it, lined up; away from cards it stays where it's dropped", async () => {
  test.setTimeout(90000);
  const browser = await launchBrowser(); const a = await newPlayer(browser, { oneByOne:true });
  await a.goto(`${BASE}/play.html?kt-test&dock`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", "60 Gamma Card"); await a.click("#joinBtn");  // (no basic lands: two of those would stack into one pile)
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  await a.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  const put = (x, y) => a.evaluate(([x, y]) => { const c = ktPlay.me.zones.lib[0]; ktPlay.move(c.iid, "bf"); const b = ktPlay.me.zones.bf.find(v => v.iid === c.iid); b.x = x; b.y = y; ktPlay.changed(); return c.iid; }, [x, y]);
  const one = await put(0.3, 0.2), two = await put(0.7, 0.55);
  const A = a.locator(`#bf .card[data-iid="${one}"]`), B = a.locator(`#bf .card[data-iid="${two}"]`);
  await a.waitForTimeout(900);
  const drop = async (loc, tx, ty, opt = {}) => {
    const r = await loc.boundingBox(), [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
    await a.mouse.move(x, y); await a.mouse.down(); await a.mouse.move(x + 10, y + 10, { steps:2 });
    await a.mouse.move(tx + r.width / 2, ty + r.height / 2, { steps:8 });
    if (opt.alt) await a.keyboard.down("Alt");
    await a.mouse.up(); if (opt.alt) await a.keyboard.up("Alt");
    await a.waitForTimeout(700);
  };
  // Dropped a little off to the right of card one, a bit low: it snaps to its right, tops even, a small gap between
  let ra = await A.boundingBox(); await drop(B, ra.x + ra.width + 14, ra.y + 12);
  let rb = await B.boundingBox(); ra = await A.boundingBox();
  expect(Math.abs(rb.y - ra.y)).toBeLessThan(1.5);
  const gap = rb.x - (ra.x + ra.width); expect(gap).toBeGreaterThan(1); expect(gap).toBeLessThan(10);
  // Dropped just under it, a little to the side: it snaps below, left edges even
  await drop(B, ra.x + 9, ra.y + ra.height + 15);
  rb = await B.boundingBox(); expect(Math.abs(rb.x - ra.x)).toBeLessThan(1.5); expect(rb.y - (ra.y + ra.height)).toBeGreaterThan(1); expect(rb.y - (ra.y + ra.height)).toBeLessThan(10);
  // Far from every card: right where it was let go
  const bf = await a.locator("#bf").boundingBox(), fx = bf.x + bf.width * 0.62, fy = bf.y + bf.height * 0.5;
  await drop(B, fx, fy); rb = await B.boundingBox(); expect(Math.abs(rb.x - fx)).toBeLessThan(2); expect(Math.abs(rb.y - fy)).toBeLessThan(2);
  // Alt while dropping: no snap, even close to a card
  await drop(B, ra.x + ra.width + 14, ra.y + 12, { alt:true });
  rb = await B.boundingBox(); expect(Math.abs(rb.y - (ra.y + 12))).toBeLessThan(2);
  await browser.close();
});
