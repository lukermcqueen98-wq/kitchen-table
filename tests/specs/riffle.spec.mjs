import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";
const ktp = (page, fn, arg) => page.evaluate(fn, arg);

test("digital table: shuffling riffles the library with a sound, on your screen and on everyone else's, and a search always shuffles", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(); const [a, b] = [await newPlayer(browser), await newPlayer(browser)];
  let room = "";
  for (const [i, p] of [a, b].entries()) {
    await p.goto(`${BASE}/play.html?kt-test${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", ["Luke", "Rick"][i]); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "30 Gamma Card\n30 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  await expect(a.locator("#libPile.riffling")).toHaveCount(0, { timeout:5000 });  // (the deal's shuffle is over)
  // Luke shuffles: his library riffles, and Rick sees Luke's library riffle too; then it settles
  await a.locator("#libPile").click({ button:"right" });
  await a.getByRole("menuitem", { name:"Shuffle", exact:true }).click();
  await expect(a.locator("#libPile")).toHaveClass(/\briffling\b/);
  await expect(b.locator(".opp .p-lib")).toHaveClass(/\briffling\b/);
  await expect(a.locator("#libPile")).not.toHaveClass(/\briffling\b/, { timeout:3000 });
  await expect(b.locator(".opp .p-lib")).not.toHaveClass(/\briffling\b/, { timeout:3000 });
  // ...with the sound of a riffle on both screens, and the log says so
  expect(await a.evaluate(() => ktPlay.cues.filter(c => c === "shuffle").length)).toBeGreaterThan(0);
  await expect.poll(() => b.evaluate(() => ktPlay.cues.filter(c => c === "shuffle").length)).toBeGreaterThan(0);
  await expect(b.locator("#log")).toContainText("Luke shuffled their library.");
  await expect(a.locator("#log")).toContainText("You shuffled your library.");
  // Searching the library always ends in a shuffle: Escape and clicking outside don't close the search
  await a.locator("#libPile").click({ button:"right" });
  await a.getByRole("menuitem", { name:/^Search/ }).first().click();
  await expect(a.locator(".modal-card h2")).toHaveText("Search your library");
  // (while Luke searches, his library carries a Searching badge on Rick's screen too)
  await expect(b.locator(".opp .p-lib.searching")).toHaveCount(1, { timeout:10000 });
  await expect(b.locator("#log")).toContainText("Luke is searching their library.");
  await a.keyboard.press("Escape"); await a.mouse.click(5, 5);
  await expect(a.locator(".modal-card h2")).toHaveText("Search your library");
  const n = await b.evaluate(() => ktPlay.players[1]?.shuffles || 0);
  await a.locator(".modal").getByRole("button", { name:"Stop searching (shuffle)" }).click();
  await expect(b.locator("#log")).toContainText("Luke searched their library and shuffled.");
  await expect(b.locator(".opp .p-lib.searching")).toHaveCount(0, { timeout:10000 });
  await expect.poll(() => b.evaluate(() => ktPlay.players[1]?.shuffles || 0)).toBe(n + 1);
  await expect(b.locator(".opp .p-lib")).toHaveClass(/\briffling\b/);
  // A basic land search: one choice per kind of basic land in the library, with how many; onto the battlefield tapped, then a shuffle
  const n2 = await b.evaluate(() => ktPlay.players[1]?.shuffles || 0), forests = await ktp(a, () => ktPlay.me.zones.lib.filter(c => ktPlay.cards.get(c.id)?.name === "Forest").length);
  await a.locator("#libPile").click({ button:"right" });
  await a.getByRole("menuitem", { name:"Search for a basic land (then shuffle)...", exact:true }).click();
  await expect(a.locator(".modal-card h2")).toHaveText("Search for a basic land");
  await expect(a.locator(".modal b")).toHaveText([`Forest (${forests})`]);  // (Forest is the only basic in this deck)
  await a.locator(".modal").getByRole("button", { name:"Onto the battlefield tapped", exact:true }).click();
  await expect(b.locator("#log")).toContainText("Luke searched their library for a basic land, put Forest onto the battlefield tapped, and shuffled.");
  await expect.poll(() => b.evaluate(() => ktPlay.players[1]?.shuffles || 0)).toBe(n2 + 1);
  expect(await ktp(a, () => ktPlay.me.zones.bf.filter(c => ktPlay.cards.get(c.id)?.name === "Forest" && c.tapped).length)).toBe(1);
  expect([...a.errors, ...b.errors]).toEqual([]);
  await browser.close();
});
