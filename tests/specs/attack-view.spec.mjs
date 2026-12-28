import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const DECK = `20 Gamma Card
20 Beta Card
20 Alpha Card`;
const ktp = (page, fn, arg) => page.evaluate(fn, arg);

test("being attacked: the attackers shown big over the attacker's mat, the same ones stacked, with Hide", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser), b = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", DECK); await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  const room = new URL(a.url()).searchParams.get("room"); await settle(a);
  await b.goto(`${BASE}/play.html?kt-test&room=${room}`);
  await b.fill("#nameIn", "Rick"); await b.selectOption("#fmtSel", "sixty"); await b.fill("#deckIn", DECK); await b.click("#joinBtn");
  await expect(a.locator(".opp", { hasText:"Rick" })).toBeVisible({ timeout:15000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game" }).click();
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  // Luke attacks Rick with fourteen creatures: twelve Gamma Cards (3/4) and two Alpha Cards
  await ktp(a, () => {
    const rick = +Object.keys(ktPlay.players).find(s => ktPlay.players[s].name === "Rick");
    ktPlay.changeTable({ turnSeat:ktPlay.mySeat });
    const take = (name, n) => { for (let i = 0; i < n; i++) { const c = ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === name); ktPlay.move(c.iid, "bf"); delete c.etb; c.atk = rick; } };
    take("Gamma Card", 12); take("Alpha Card", 2); ktPlay.changed();
  });
  const box = b.locator("#defendBox");
  await expect(box).toContainText("Luke attacks you", { timeout:15000 });
  await expect(box).toContainText("14 creatures");
  // (the same card attacking more than once is one card with how many; enough to knock Rick out says so)
  await expect(box.locator(".dcard")).toHaveCount(2);
  await expect(box.getByRole("button", { name:"12 of Gamma Card: show each one" })).toHaveText("×12");
  await expect(box.locator(".ddmg").first()).toHaveText("36 damage");
  await expect(box.locator(".dlethal")).toHaveText("Lethal if unblocked");
  await expect(box).toContainText("The same cards are stacked");
  // (it sits over Luke's mat, never over Rick's life)
  await expect.poll(() => b.evaluate(() => { const r = document.querySelector("#defendBox").getBoundingClientRect(), f = document.querySelector(".opp .oframe").getBoundingClientRect(), l = document.querySelector("#side .lifebox").getBoundingClientRect();
    return { top:Math.abs(r.top - f.top) < 2, clear:r.bottom <= l.top || r.top >= l.bottom || r.right <= l.left || r.left >= l.right }; })).toEqual({ top:true, clear:true });
  await b.screenshot({ path:`${process.env.SHOT_DIR || "test-results"}/attack-view.png` }).catch(() => {});
  // Spread the stack out: each Gamma Card on its own
  await box.getByRole("button", { name:"12 of Gamma Card: show each one" }).click();
  await expect(box.locator(".dcard")).toHaveCount(13);
  // Hide: a small bar with the totals; Show brings it all back
  await box.getByRole("button", { name:"Hide", exact:true }).click();
  await expect(box.locator(".dcard")).toHaveCount(0); await expect(box).toContainText("Luke attacks you (14)"); await expect(box).toContainText("36 at you");
  await expect(b.locator("#defendDim")).toBeHidden();
  await box.getByRole("button", { name:"Show", exact:true }).click(); await expect(box.locator(".dcard")).toHaveCount(13);
  await box.getByRole("button", { name:"Got it", exact:true }).click(); await expect(box).toBeHidden(); await expect(b.locator("#defendDim")).toBeHidden();
  for (const p of [a, b]) expect(p.errors).toEqual([]);
  await browser.close();
});

test("Commander damage tracker: it opens from the chips in the middle box, and from a tab on a small screen", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(), ps = []; let room = "";
  for (const name of ["Luke", "Rick"]) {
    const p = await newPlayer(browser); ps.push(p);
    await p.goto(`${BASE}/play.html?kt-test${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", name); await p.selectOption("#fmtSel", "cmdr");
    await p.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest"); await p.click("#joinBtn");
    await expect(p.locator(".modal-card h2")).toHaveText("Who is your commander?", { timeout:15000 });
    await p.locator(".modal").getByRole("button", { name:"Done", exact:true }).click();
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  const [luke, rick] = ps;
  await expect(luke.locator(".opp")).toHaveCount(1, { timeout:30000 });
  const tab = luke.locator("#cmdTab"), t = luke.locator("#cmdTrack");
  // At the table: click your chips in the middle box; Esc or the ✕ closes it
  await expect(tab).toBeHidden(); await expect(t).toBeHidden();
  await luke.locator("#hubMe .hchip").first().click(); await expect(t).toBeVisible(); await luke.keyboard.press("Escape"); await expect(t).toBeHidden();
  // A small screen: the tab on the right edge
  await luke.setViewportSize({ width:800, height:900 });
  await expect(tab).toBeVisible(); await expect(tab.locator(".ct-open")).toHaveText("Commander damage"); await expect(t).toBeHidden();
  await tab.click(); await expect(t).toBeVisible(); await expect(tab).toHaveAttribute("aria-expanded", "true");
  await t.getByRole("button", { name:"One more: commander damage from Rick's Gamma Card" }).click();
  await expect(t.locator(".ct-n")).toHaveText("1"); await expect(luke.locator("#lifeOut")).toHaveText("39");
  await tab.click(); await expect(t).toBeHidden();
  // (closed, the tab shows the most anyone has taken)
  await expect(luke.locator("#cmdBadge")).toHaveText("1");
  await rick.evaluate(() => { const iid = ktPlay.players[1].cz[0]?.iid || ktPlay.players[1].bf.find(c => c.cmdr).iid; ktPlay.me.cmd[`1:${iid}`] = 17; ktPlay.changed(); });
  await expect(luke.locator("#cmdBadge")).toHaveText("17", { timeout:15000 }); await expect(luke.locator("#cmdBadge")).toHaveClass(/danger/);
  for (const p of ps) expect(p.errors).toEqual([]);
  await browser.close();
});
