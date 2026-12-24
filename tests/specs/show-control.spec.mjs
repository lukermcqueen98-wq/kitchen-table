import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const DECK = `20 Gamma Card
20 Beta Card
20 Alpha Card`;
const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const menu = (page, name) => page.getByRole("menuitem", { name, exact:true }).click();
const button = (page, name) => page.locator(".modal").getByRole("button", { name, exact:true }).click();

test("show your hand or a card to chosen players; another player's library; controlling another player's turn", async () => {
  test.setTimeout(180000);
  const browser = await launchBrowser(), ps = []; let room = "";
  for (const name of ["Luke", "Rick", "Sam"]) {
    const p = await newPlayer(browser); ps.push(p);
    await p.goto(`${BASE}/play.html?kt-test${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", name); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", DECK); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  const [luke, rick, sam] = ps;
  for (const p of ps) await expect(p.locator(".opp")).toHaveCount(2, { timeout:30000 });
  // (Luke goes first, so Rick's turn comes next)
  await luke.click("#startBtn"); await button(luke, "Start the game");
  for (const p of ps) await button(p, "Keep");
  await ktp(luke, () => ktPlay.changeTable({ turnSeat:1, order:[1, 2, 3], firstSeat:1 }));
  const seatOf = (p, name) => ktp(p, n => +Object.entries(ktPlay.players).find(([, x]) => x.name === n)[0], name);
  const rickSeat = await seatOf(luke, "Rick");
  const oppEl = (p, seat) => p.locator(`.opp[data-seat="${seat}"]`);

  // Show my hand to Rick only (Table menu): Rick sees it, Sam doesn't; everyone's log says who was shown
  await ktp(luke, () => document.querySelector("#showHandBtn").click());
  await luke.locator(".modal label", { hasText:"Rick" }).locator("input").check(); await button(luke, "Show");
  await expect(rick.locator(".modal-card h2")).toHaveText("Luke showed you their hand (7 cards)", { timeout:15000 });
  await expect(rick.locator(".modal .gcard")).toHaveCount(7);
  await expect(sam.locator("#log")).toContainText("Luke showed Rick their hand (7 cards).", { timeout:15000 });
  await expect(sam.locator(".modal-card h2")).toHaveCount(0);
  await button(rick, "Close");
  // One card, to Rick and Sam (its menu in the hand)
  await luke.locator("#hand .card").first().click({ button:"right" }); await menu(luke, "Show this card to...");
  await luke.locator(".modal").getByRole("button", { name:"Everyone" }).click(); await button(luke, "Show");
  for (const p of [rick, sam]) { await expect(p.locator(".modal-card h2")).toHaveText("Luke showed you a card", { timeout:15000 }); await expect(p.locator(".modal .gcard")).toHaveCount(1); await button(p, "Close"); }

  // Rick's library, from Luke's screen (right-click it): mill 2, then look at the top 3 and put one on the bottom
  const rickLib = () => ktp(rick, () => ktPlay.me.zones.lib.map(c => c.iid));
  const before = await rickLib();
  await luke.mouse.move(5, 5);
  await oppEl(luke, rickSeat).locator(".p-lib").click({ button:"right" }); await menu(luke, "Mill...");
  await luke.locator(".modal input").fill("2"); await button(luke, "OK");
  await expect.poll(() => ktp(rick, () => ktPlay.me.zones.gy.length), { timeout:15000 }).toBe(2);
  await expect(rick.locator("#log")).toContainText("Luke milled 2 of Rick's cards");
  await oppEl(luke, rickSeat).locator(".p-lib").click({ button:"right" }); await menu(luke, "Look at the top cards (only you)...");
  await luke.locator(".modal input").fill("3"); await button(luke, "OK");
  await expect(luke.locator(".modal .gcard")).toHaveCount(3, { timeout:15000 });
  await luke.locator(".modal .gcard").first().getByRole("button", { name:"Bottom" }).click(); await button(luke, "Done");
  await expect.poll(async () => (await rickLib()).at(-1), { timeout:15000 }).toBe(before[2]);
  expect((await rickLib())[0]).toBe(before[3]);
  await expect(sam.locator("#log")).toContainText("Luke looked at the top 3 cards of Rick's library: 1 on the bottom.", { timeout:15000 });
  // Search Rick's library (only Luke sees it): one card into Rick's graveyard, then it's shuffled
  const libN = (await rickLib()).length;
  await oppEl(luke, rickSeat).locator(".p-lib").click({ button:"right" }); await menu(luke, "Search it (only you see it)...");
  await expect(luke.locator(".modal .gcard")).toHaveCount(libN, { timeout:15000 });
  const picked = await luke.locator(".modal .gcard .card").nth(5).getAttribute("data-iid");
  await luke.locator(".modal .gcard").nth(5).getByRole("button", { name:"Graveyard" }).click(); await button(luke, "Done");
  await expect.poll(() => ktp(rick, iid => ktPlay.me.zones.gy.some(c => c.iid === iid), picked), { timeout:15000 }).toBe(true);
  expect((await rickLib()).length).toBe(libN - 1);
  await expect(rick.locator("#log")).toContainText("Luke searched Rick's library:", { timeout:15000 });
  await expect(rick.locator("#log")).toContainText("then shuffled it.");
  // Make Rick draw a card
  const hand0 = await ktp(rick, () => ktPlay.me.zones.hand.length);
  await oppEl(luke, rickSeat).locator(".p-lib").click({ button:"right" }); await menu(luke, "Make Rick draw a card");
  await expect.poll(() => ktp(rick, () => ktPlay.me.zones.hand.length), { timeout:15000 }).toBe(hand0 + 1);

  // Controlling Rick's turn: right-click his mat, ask; he allows; Luke sees his hand and plays a card from it
  await oppEl(luke, rickSeat).locator(".obf").click({ button:"right", position:{ x:20, y:20 } }); await menu(luke, "Ask to control Rick's turn...");
  await expect(rick.locator(".modal-card h2")).toHaveText("Luke asks to control your turn", { timeout:15000 }); await button(rick, "Allow");
  await expect(luke.locator("#ctlBox")).toContainText(`You control Rick's turn: their hand (${hand0 + 1})`, { timeout:15000 });
  await expect(rick.locator("#ctlBox")).toContainText("Luke is controlling your turn");
  const card = await ktp(rick, () => ktPlay.me.zones.hand[0].iid);
  await luke.locator(`#ctlBox .ctlcard[data-iid="${card}"]`).click(); await menu(luke, "Play it (or cast it)");
  await expect.poll(() => ktp(rick, iid => ktPlay.me.zones.bf.some(c => c.iid === iid), card), { timeout:15000 }).toBe(true);
  await expect(luke.locator("#ctlBox")).toContainText(`their hand (${hand0})`, { timeout:15000 });
  await expect(sam.locator("#log")).toContainText("(controlling Rick's turn)", { timeout:15000 });
  // Rick's turn comes and goes: Luke ends it for him, and the control is over
  await ktp(luke, () => ktPlay.changeTable({ turnSeat:2, turnNum:2 }));
  await expect.poll(() => ktp(rick, () => ktPlay.table.turnSeat)).toBe(2);
  await luke.locator("#ctlBox").getByRole("button", { name:"End their turn" }).click();
  await expect.poll(() => ktp(rick, () => ktPlay.table.turnSeat), { timeout:15000 }).toBe(3);
  await expect(luke.locator("#ctlBox")).toBeHidden({ timeout:15000 }); await expect(rick.locator("#ctlBox")).toBeHidden();
  await browser.close();
});
