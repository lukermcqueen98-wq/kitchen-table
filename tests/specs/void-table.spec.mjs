import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

// The table: square mats over the void, and one set of card positions that every screen agrees on
test("three players: open seats fill as people sit down, your wide mat reaches the others whole, and drops land where you let go", async () => {
  test.setTimeout(150000);
  const browser = await launchBrowser(), ps = []; let room = "";
  for (const name of ["Luke", "Rick", "Sam"]) {
    const p = await newPlayer(browser); ps.push(p); await p.setViewportSize({ width:1600, height:900 });
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", name); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "30 Gamma Card\n30 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); await expect(p.locator(".oppwait")).toHaveCount(3); }
  }
  const [a, b] = ps;
  for (const p of ps) { await expect(p.locator(".opp")).toHaveCount(2, { timeout:30000 }); await expect(p.locator(".oppwait")).toHaveCount(1); }
  await a.click("#hubStart"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  for (const p of ps) { await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click(); await expect(p.locator(".oppwait")).toHaveCount(0); }
  // Three creatures (basic lands would stack into one) along Luke's wide mat, the last near its far end
  const ids = await a.evaluate(() => { const z = ktPlay.me.zones, c = [...z.hand, ...z.lib].filter(c => ktPlay.cards.get(c.id)?.name === "Gamma Card").slice(0, 3).map(c => c.iid); c.forEach(i => ktPlay.move(i, "bf")); ktPlay.me.zones.bf.forEach((c, i) => { c.x = [.05, .8, 1.5][i]; c.y = [.62, .62, .62][i]; }); ktPlay.changed(); return ktPlay.me.zones.bf.map(c => c.iid); });
  const xs = (p, ids) => p.evaluate(ids => ids.map(i => { const r = document.querySelector(`.card[data-iid="${i}"]`)?.getBoundingClientRect(); return r ? [r.left, r.right, r.top, r.bottom] : null; }), ids);
  await expect.poll(async () => (await xs(b, ids)).every(Boolean), { timeout:15000 }).toBe(true); await b.waitForTimeout(900);
  const mine = await xs(a, ids), mat = await a.locator("#bf").boundingBox();
  expect(mine[2][0]).toBeGreaterThan(mat.x + mat.width * .7);
  // Rick sees all three inside Luke's quarter, apart from each other, in the same order from Luke's corner, clear of his piles
  const seen = await xs(b, ids), f = await b.locator('.opp[data-seat="1"] .oframe').boundingBox(), right = f.x > 100;
  const from = seen.map(r => right ? f.x + f.width - r[1] : r[0] - f.x);
  expect(from[0]).toBeLessThan(from[1]); expect(from[1]).toBeLessThan(from[2]);
  for (const r of seen) { expect(r[0]).toBeGreaterThanOrEqual(f.x); expect(r[1]).toBeLessThanOrEqual(f.x + f.width); }
  const piles = await b.locator('.opp[data-seat="1"] .opile').evaluateAll(l => l.map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => [r.left, r.right, r.top, r.bottom]));
  for (const p of piles) for (const r of seen) expect(r[0] < p[1] - 2 && r[1] > p[0] + 2 && r[2] < p[3] - 2 && r[3] > p[2] + 2, `card ${r} under pile ${p}`).toBe(false);
  // Dragging a card to a spot on the wide mat leaves it there
  const c = a.locator(`#bf .card[data-iid="${ids[0]}"]`), box = await c.boundingBox(), to = { x:mat.x + mat.width * .6, y:mat.y + mat.height * .45 };
  await a.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await a.mouse.down(); await a.mouse.move(to.x, to.y, { steps:8 }); await a.keyboard.down("Alt"); await a.mouse.up(); await a.keyboard.up("Alt"); await a.waitForTimeout(700);
  const now = await c.boundingBox(); expect(Math.hypot(now.x + now.width / 2 - to.x, now.y + now.height / 2 - to.y)).toBeLessThan(12);
  // Whose turn: the light runs round that player's mat on every screen, gold on their own, their color on the others'
  const seat = await a.evaluate(() => ktPlay.table.turnSeat);
  for (const [i, p] of ps.entries()) {
    const f = i + 1 === seat ? "#myFrame" : `.opp[data-seat="${seat}"] .oframe`;
    await expect.poll(() => p.evaluate(f => { const [x, y] = ["#turnOrbit", f].map(q => document.querySelector(q).getBoundingClientRect()); return Math.max(...["left", "top", "width", "height"].map(k => Math.abs(x[k] - y[k]))); }, f)).toBeLessThan(2);
    const gold = await p.evaluate(() => getComputedStyle(document.querySelector("#turnOrbit rect:nth-child(4)")).stroke === "rgb(255, 207, 90)"); expect(gold).toBe(i + 1 === seat);
  }
  // (and it does run: a little further along at each look, not still and then jumping)
  const lap = await a.evaluate(() => { const r = document.querySelector("#turnOrbit rect"), m = r.getAnimations()[0]; m.pause(); const at = [0, .25, .5, .75].map(k => { m.currentTime = m.effect.getTiming().duration * k; return parseFloat(getComputedStyle(r).strokeDashoffset); }); m.play(); return at; });
  expect(lap).toEqual([0, -25, -50, -75]);
  // On your turn, every attack box can be clicked: none is under the middle box
  const turn = await a.evaluate(() => ktPlay.table.turnSeat), me = ps[turn - 1];
  await me.locator("#attackBtn").click(); await expect(me.locator("#atkBar .atkdrop")).toHaveCount(2); await me.waitForTimeout(500);
  expect(await me.evaluate(() => { const s = document.querySelector("#atkBar .atkside").getBoundingClientRect(), hub = document.querySelector("#side").getBoundingClientRect();
    return [...document.querySelectorAll("#atkBar .atkdrop")].every(e => { const r = e.getBoundingClientRect(); return [s, hub].every(q => r.right <= q.left || r.left >= q.right || r.bottom <= q.top || r.top >= q.bottom); }); })).toBe(true);
  // Animations off: nothing on the table moves by itself
  await me.evaluate(() => document.body.classList.add("nomotion"));
  expect(await me.evaluate(() => document.getAnimations().filter(x => x.playState === "running" && x.effect.getTiming().iterations === Infinity && x.effect.target.closest("#table")).map(x => x.animationName))).toEqual([]);
  for (const p of ps) expect(p.errors).toEqual([]);
  await browser.close();
});
