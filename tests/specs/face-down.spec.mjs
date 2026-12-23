import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const DECK = `20 Gamma Card
20 Beta Card
20 Alpha Card`;  // (Rick's deck check names these; the test only looks at what's said about Luke's moves)
const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const fetchTo = (page, name, zone) => ktp(page, ([name, zone]) => { const c = ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === name); ktPlay.move(c.iid, zone); delete c.etb; return c.iid; }, [name, zone]);
const zoneOf = (page, iid) => ktp(page, iid => { for (const [z, l] of Object.entries(ktPlay.me.zones)) { const c = l.find(c => c.iid === iid); if (c) return `${z}${c.fd ? " fd" : ""}`; } return ""; }, iid);

test("face down: exile from hand or the battlefield face down, and put a card onto the battlefield face down, hidden from everyone else", async () => {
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
  const menu = (page, name) => page.getByRole("menuitem", { name, exact:true }).click();

  // From your hand: Exile face down (right-click the card)
  const h = await fetchTo(a, "Beta Card", "hand");
  await a.locator(`#hand .card[data-iid="${h}"]`).click({ button:"right" }); await menu(a, "Exile face down");
  expect(await zoneOf(a, h)).toBe("ex fd");
  await expect(a.locator("#log")).toContainText("You exiled a card face down.");
  await expect(b.locator("#log")).toContainText("Luke exiled a card face down.", { timeout:15000 });
  // (Rick never learns what it was)
  await b.waitForTimeout(500);
  expect(await ktp(b, () => JSON.stringify(ktPlay.players[1].ex))).not.toContain("Beta");
  await expect(b.locator("#log li", { hasText:"Luke exiled" })).not.toContainText("Beta Card");

  // From the battlefield: its panel's "Exile face down" (it was face up, so the log can name it)
  const g = await fetchTo(a, "Gamma Card", "bf");
  await a.locator(`#bf .card[data-iid="${g}"]`).click({ button:"right" });
  await a.locator(".modal").getByRole("button", { name:"Exile face down", exact:true }).click();
  expect(await zoneOf(a, g)).toBe("ex fd");
  await expect(b.locator("#log")).toContainText("Luke exiled Gamma Card face down.", { timeout:15000 });

  // From the graveyard list: onto the battlefield face down (a 2/2 nobody else can see)
  const al = await fetchTo(a, "Alpha Card", "gy");
  // (the mouse off the hand first: its big preview covers the piles)
  await a.mouse.move(700, 200); await a.locator("#gyPile").click({ button:"right" }); await menu(a, "See it (cast, return, reanimate...)");
  await a.locator(".modal .gcard", { has:a.locator(`[data-iid="${al}"]`) }).getByRole("button", { name:"Battlefield face down" }).click();
  expect(await zoneOf(a, al)).toBe("bf fd");
  await expect(b.locator(`.obf .card[data-iid="${al}"]`)).toHaveCount(1, { timeout:15000 });
  expect(await ktp(b, iid => ktPlay.players[1].bf.find(c => c.iid === iid)?.id || "hidden", al)).toBe("hidden");

  // And back: turned face up in exile from the exile list, everyone sees it again
  await a.keyboard.press("Escape");
  await a.mouse.move(700, 200); await a.locator("#exPile").click({ button:"right" }); await menu(a, "See it (cast, play, time counters...)");
  await a.locator(".modal .gcard", { has:a.locator(`[data-iid="${h}"]`) }).getByRole("button", { name:"Turn face up" }).click();
  expect(await zoneOf(a, h)).toBe("ex");
  await expect(b.locator("#log")).toContainText("Luke turned Beta Card face up in exile.", { timeout:15000 });
  await browser.close();
});
