import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle, tool } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const opp = (page, name) => page.locator(".opp", { hasText:name });
const ktp = (page, fn, arg) => page.evaluate(fn, arg);
// (ending a turn with more than 7 cards asks for discards; these tests keep them)
const keepHand = async page => { const k = page.locator(".modal").getByRole("button", { name:"Keep them (no maximum hand size)" }); if (await k.isVisible()) await k.click(); };
const button = (page, name) => page.locator(".modal").getByRole("button", { name, exact:true }).click();

test("digital table: players who are out are skipped in turn order (0 life, or conceding)", async () => {
  test.setTimeout(180000);
  const browser = await launchBrowser();
  const [a, b, c] = [await newPlayer(browser), await newPlayer(browser), await newPlayer(browser)];
  const names = ["Luke", "Rick", "Sam"], pages = [a, b, c];
  for (const [i, p] of pages.entries()) {
    const room = i ? new URL(a.url()).searchParams.get("room") : "";
    await p.goto(`${BASE}/play.html?kt-test${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", names[i]); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "30 Gamma Card\n30 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!i) await settle(a);
  }
  await expect(a.locator(".opp")).toHaveCount(2, { timeout:20000 });
  await expect(c.locator(".opp")).toHaveCount(2, { timeout:20000 });
  await a.click("#startBtn"); await button(a, "Start the game");
  for (const p of pages) await button(p, "Keep");
  const turn = () => ktp(a, () => ktPlay.table.turnSeat);
  const pass = async () => { const s = await turn(), n = await ktp(a, () => ktPlay.table.turnNum); await pages[s - 1].click("#nextTurn"); await keepHand(pages[s - 1]); await expect.poll(() => ktp(a, () => ktPlay.table.turnNum)).toBe(n + 1); };

  // No maximum hand size is applied: ending his turn with 9 cards just passes the turn (discarding is by hand)
  while (await turn() !== 1) await pass();
  await ktp(a, () => { ktPlay.draw(9 - ktPlay.me.zones.hand.length, true); });
  const n0 = await ktp(a, () => ktPlay.table.turnNum);
  await a.click("#nextTurn");
  await expect.poll(() => ktp(a, () => ktPlay.table.turnNum)).toBe(n0 + 1);
  expect(await ktp(a, () => ktPlay.me.zones.hand.length)).toBe(9);

  // Sam hits 0 life on his own turn: he's asked, says he's out, and his turn passes on by itself
  while (await turn() !== 3) await pass();
  await ktp(c, () => { const k = ktPlay.me.zones.lib.find(x => ktPlay.cards.get(x.id)?.name === "Gamma Card"); ktPlay.move(k.iid, "bf"); });
  await expect(opp(a, "Sam").locator(".obf .card")).toHaveCount(1);
  await ktp(c, () => { ktPlay.me.life = 1; });
  await c.click("#lifeMinus");
  await expect(c.locator(".modal-card h2")).toHaveText("Are you out of this game?");
  await expect(c.locator(".modal")).toContainText("You're at 0 life.");
  await button(c, "I'm out");
  // (the turn order is shuffled at the start; after Sam comes whichever of Luke and Rick follows him in it)
  const order = await ktp(a, () => ktPlay.table.order), after = s => order[(order.indexOf(s) + 1) % 3];
  const afterSam = after(3), other = afterSam === 1 ? 2 : 1;
  await expect.poll(turn).toBe(afterSam);
  for (const p of [a, b]) await expect(opp(p, "Sam").locator(".badge.out")).toHaveText("Out");
  await expect(c.locator("#myBadges")).toContainText("You're out");
  await expect(a.locator("#log")).toContainText("Sam is out of the game (at 0 life).");
  await expect(opp(a, "Sam").locator(".obf .card")).toHaveCount(0);  // (his cards leave the game with him)

  // Turns go back and forth between Luke and Rick... never Sam
  const seen = [];
  for (let k = 0; k < 4; k++) { await pass(); seen.push(await turn()); }
  expect(seen).toEqual([other, afterSam, other, afterSam]);

  // Rick concedes: Luke is the last one standing
  await tool(b, "#outBtn");
  await expect(opp(a, "Rick").locator(".badge.out")).toHaveText("Out");
  await expect(a.locator("#log")).toContainText("Luke is the last one standing.");
  await pass();
  expect(await turn()).toBe(1);
  expect([...a.errors, ...b.errors, ...c.errors]).toEqual([]);
  await browser.close();
});

test("digital table: a player who's out and has left never holds up the game, even if the turn lands on them", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser();
  const [a, b, c] = [await newPlayer(browser), await newPlayer(browser), await newPlayer(browser)];
  const names = ["Luke", "Rick", "Sam"], pages = [a, b, c];
  for (const [i, p] of pages.entries()) {
    const room = i ? new URL(a.url()).searchParams.get("room") : "";
    await p.goto(`${BASE}/play.html?kt-test${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", names[i]); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "30 Gamma Card\n30 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!i) await settle(a);
  }
  await expect(a.locator(".opp")).toHaveCount(2, { timeout:20000 }); await expect(c.locator(".opp")).toHaveCount(2, { timeout:20000 });
  await a.click("#startBtn"); await button(a, "Start the game");
  for (const p of pages) await button(p, "Keep");
  const turn = () => ktp(a, () => ktPlay.table.turnSeat);
  // Rick concedes and closes the page
  await tool(b, "#outBtn");
  await expect(opp(a, "Rick").locator(".badge.out")).toHaveText("Out");
  await expect(opp(c, "Rick").locator(".badge.out")).toHaveText("Out");
  await b.close();
  // The turn lands on him anyway (someone passed it in the same moment): it moves on by itself, to whoever's next
  const order = await ktp(a, () => ktPlay.table.order), afterRick = order[(order.indexOf(2) + 1) % 3];
  const n = await ktp(a, () => ktPlay.table.turnNum);
  await ktp(a, n => ktPlay.changeTable({ turnSeat:2, turnNum:n + 1, phase:0 }), n);
  await expect.poll(turn, { timeout:10000 }).toBe(afterRick);
  expect(await ktp(a, () => ktPlay.table.turnNum)).toBe(n + 2);  // (passed on once, not twice)
  await expect(a.locator("#log")).toContainText("Rick is out: their turn is skipped.");
  // And passing goes between Luke and Sam from then on
  const seen = [];
  for (let k = 0; k < 4; k++) { const s = await turn(), m = await ktp(a, () => ktPlay.table.turnNum); await pages[s - 1].click("#nextTurn"); await keepHand(pages[s - 1]); await expect.poll(() => ktp(a, () => ktPlay.table.turnNum)).toBe(m + 1); seen.push(await turn()); }
  expect(seen.includes(2)).toBe(false);
  expect(new Set(seen)).toEqual(new Set([1, 3]));
  await browser.close();
});
