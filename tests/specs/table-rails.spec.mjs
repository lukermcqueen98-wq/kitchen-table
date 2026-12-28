import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const boards = page => page.evaluate(() => [...document.querySelectorAll("#myFrame, .oframe")].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(","); }));

test("digital table: the next thing to do in the middle, and the tools on a right-click of your mat", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(), ps = []; let room = "";
  for (const name of ["Luke", "Rick", "Sam"]) {
    const p = await newPlayer(browser); ps.push(p);
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", name); await p.selectOption("#fmtSel", "cmdr");
    await p.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest"); await p.click("#joinBtn");
    await expect(p.locator(".modal-card h2")).toHaveText("Who is your commander?", { timeout:15000 });
    await p.locator(".modal").getByRole("button", { name:"Done", exact:true }).click();
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  for (const p of ps) await expect(p.locator(".opp")).toHaveCount(2, { timeout:30000 });
  const a = ps[0];
  // Before the game: the open fourth seat shows the void behind the table, and Start game is in the middle too
  await a.setViewportSize({ width:1920, height:910 });
  await expect(a.locator(".oppwait")).toHaveCount(1); await expect(a.locator("#hubStart")).toBeVisible();
  await expect(a.locator("details.tmenu > summary")).toHaveText(["Table", "Game"]); await expect(a.locator("#logBtn")).toBeVisible();
  // The game starts: the player whose turn it is has Go to combat and End my turn in the middle; the others see whose turn it is
  await a.locator("#hubStart").click(); await a.locator(".modal").getByRole("button", { name:"Start the game" }).click();
  for (const p of ps) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  // (three players: no open seats left, and you have the whole near half)
  await expect(a.locator(".oppwait")).toHaveCount(0);
  await expect.poll(() => a.evaluate(() => { const m = document.querySelector("#myFrame").getBoundingClientRect(); return Math.round(m.left) + Math.round(innerWidth - m.right); })).toBe(0);
  const turn = await ktp(a, () => ktPlay.table.turnSeat), me = ps[turn - 1], other = ps[turn % 3];
  await me.setViewportSize({ width:1920, height:910 }); await other.setViewportSize({ width:1920, height:910 });
  await expect(me.locator("#attackBtn")).toHaveText("Go to combat"); await expect(me.locator("#endTurnBtn")).toBeVisible();
  await expect(other.locator("#attackBtn")).toBeHidden(); await expect(other.locator("#endTurnBtn")).toBeHidden();
  await expect(me.locator("#phaseRow")).toHaveCount(0);  // (no steps of the turn in the middle)
  await expect(other.locator("#turnToken")).toContainText("is up");
  const frames = p => p.evaluate(() => new Promise(r => { let n = 4; const f = () => --n ? requestAnimationFrame(f) : r(); requestAnimationFrame(f); }));
  await frames(me);
  const before = await boards(me);
  // Draw a card from the menu on a right-click of your mat
  const hand = await me.locator("#hand .card").count(), mat = await me.locator("#myFrame").boundingBox();
  await me.mouse.click(mat.x + 420, mat.y + 60, { button:"right" });
  await me.locator("#menu button", { hasText:"Draw a card" }).click(); await expect(me.locator("#hand .card")).toHaveCount(hand + 1);
  // Go to combat: the attack panel covers the top of the middle box, not your life
  await me.locator("#attackBtn").click();
  await expect(me.locator("#atkBar .atksteps .on")).toHaveText(/Pick attackers/);
  await expect(me.locator(".opp.atkt")).toHaveCount(2);
  await expect.poll(() => me.evaluate(() => { const l = document.querySelector("#side .lifebox").getBoundingClientRect(), p = document.querySelector("#atkBar .atkside").getBoundingClientRect(); return p.bottom <= l.top + 1 || p.left >= l.right; })).toBe(true);  // (once it has slid in)
  await me.locator("#atkBar").getByRole("button", { name:"Cancel", exact:true }).click(); await expect(me.locator("#atkBar")).toBeHidden();
  // End my turn passes the turn
  expect(await boards(me)).toEqual(before);  // (none of it moved the boards)
  await ktp(me, () => { while (ktPlay.me.zones.hand.length > 7) ktPlay.move(ktPlay.me.zones.hand[0].iid, "lib"); });  // (no discarding down to seven first)
  await me.locator("#endTurnBtn").click();
  await expect.poll(() => ktp(a, () => ktPlay.table.turnSeat), { timeout:15000 }).not.toBe(turn);
  // Log & chat opens over the table and closes with Esc, moving nothing
  const full = await boards(a);
  await a.locator("#logBtn").click(); await expect(a.locator("aside#panel #chatIn")).toBeVisible();
  await a.keyboard.press("Escape"); await expect(a.locator("aside#panel #chatIn")).toBeHidden();
  expect(await boards(a)).toEqual(full);
  for (const p of ps) expect(p.errors).toEqual([]);
  await browser.close();
});
