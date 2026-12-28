import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const put = (page, spots) => ktp(page, spots => spots.map(([x, y]) => { const c = ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === "Gamma Card"); ktPlay.move(c.iid, "bf"); c.x = x; c.y = y; delete c.etb; return c.iid; }), spots);

test("digital table: pick several cards (a box, or Ctrl-click), tap them all with one click, and a menu for all of them", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(); const [a, b] = [await newPlayer(browser, { oneByOne:true }), await newPlayer(browser, { oneByOne:true })];
  let room = "";
  for (const [i, p] of [a, b].entries()) {
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", ["Luke", "Rick"][i]); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "30 Gamma Card\n30 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  const ids = await put(a, [[0.1, 0.1], [0.25, 0.1], [0.4, 0.1], [0.6, 0.55]]);
  await ktp(a, () => ktPlay.changed());
  const card = id => a.locator(`#bf .card[data-iid="${id}"]`);
  await expect(card(ids[3])).toBeVisible(); await a.waitForTimeout(500);
  // A box from an empty spot around the first three picks them (not the fourth)
  const bf = await a.locator("#bf").boundingBox(), c3 = await card(ids[2]).boundingBox();
  await a.mouse.move(bf.x + 4, bf.y + 4); await a.mouse.down(); await a.mouse.move(c3.x + c3.width + 6, c3.y + c3.height + 6, { steps:8 }); await a.mouse.up();
  await expect(a.locator("#bf .card.picked")).toHaveCount(3);
  // Ctrl-click adds the fourth, and takes it away again
  await card(ids[3]).click({ modifiers:["Control"] }); await expect(a.locator("#bf .card.picked")).toHaveCount(4);
  await card(ids[3]).click({ modifiers:["Control"] }); await expect(a.locator("#bf .card.picked")).toHaveCount(3);
  // A click on one of them taps all three, and another untaps them; everyone sees it
  await card(ids[1]).click();
  for (const id of ids.slice(0, 3)) await expect(card(id)).toHaveClass(/tapped/);
  await expect(card(ids[3])).not.toHaveClass(/tapped/);
  await expect(b.locator("#log")).toContainText("Luke tapped 3 cards: Gamma Card, Gamma Card, Gamma Card.");
  await card(ids[0]).click();
  for (const id of ids.slice(0, 3)) await expect(card(id)).not.toHaveClass(/tapped/);
  // Right-click one of them: a menu for all of them; put them into the graveyard
  await card(ids[2]).click({ button:"right" });
  await expect(a.locator("#menu")).toContainText("3 cards picked");
  await a.getByRole("menuitem", { name:"Put them into your graveyard", exact:true }).click();
  await expect(a.locator("#bf .card")).toHaveCount(1);
  expect(await ktp(a, () => ktPlay.me.zones.gy.length)).toBe(3);
  await expect(b.locator("#log")).toContainText("Luke put 3 cards (Gamma Card, Gamma Card, Gamma Card) into their graveyard.");
  // Control: pick two more, give both to Rick from the menu
  const more = await put(a, [[0.1, 0.5], [0.25, 0.5]]); await ktp(a, () => ktPlay.changed());
  await card(more[0]).click({ modifiers:["Shift"] }); await card(more[1]).click({ modifiers:["Shift"] });
  await card(more[1]).click({ button:"right" });
  await a.getByRole("menuitem", { name:"Give control of them to Rick", exact:true }).click();
  for (const id of more) await expect(b.locator(`#bf .card[data-iid="${id}"]`)).toBeVisible({ timeout:15000 });
  await expect(b.locator("#log")).toContainText("Luke gave control of 2 cards (Gamma Card, Gamma Card) to Rick.");
  // A click on an empty spot lets go
  await card(ids[3]).click({ modifiers:["Control"] }); await expect(a.locator("#bf .card.picked")).toHaveCount(1);
  await a.mouse.click(bf.x + bf.width * 0.8, bf.y + 8); await expect(a.locator("#bf .card.picked")).toHaveCount(0);
  expect([...a.errors, ...b.errors]).toEqual([]);
  await browser.close();
});
