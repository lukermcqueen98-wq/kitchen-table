import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle, tool } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const DECK = `12 Gamma Card
18 Forest`;
const opp = (page, name) => page.locator(".opp", { hasText:name });
async function join(page, name, room, { watch = false, deckName = "" } = {}){
  await page.goto(`${BASE}/play.html?kt-test${room ? "&room=" + room : ""}`);
  await page.fill("#nameIn", name); await page.selectOption("#fmtSel", "sixty");
  if (watch) await page.check("#watchIn"); else { await page.fill("#deckIn", DECK); if (deckName) await page.fill("#deckName", deckName); }
  await page.click("#joinBtn");
  await expect(page.locator("#table")).toBeVisible({ timeout:15000 });
  return new URL(page.url()).searchParams.get("room");
}

test("digital table: chat, watching, a dropped connection, and a new game", async () => {
  test.setTimeout(180000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser), b = await newPlayer(browser), c = await newPlayer(browser);
  const room = await join(a, "Luke", "", { deckName:"Gammas" }); await settle(a);
  await join(b, "Rick", room, { deckName:"Forests" });
  await expect(opp(a, "Rick")).toBeVisible({ timeout:15000 });

  // Watching: Sam joins without a deck; he sees both players and has no side of his own
  await join(c, "Sam", room, { watch:true });
  await expect(c.locator(".opp")).toHaveCount(2, { timeout:15000 });
  await expect(c.locator("#me")).toBeHidden();
  await expect(c.locator("#startBtn")).toBeHidden();
  await expect(a.locator("#watchers")).toHaveText("Watching: Sam", { timeout:10000 });
  await expect(a.locator(".opp")).toHaveCount(1);  // (people watching aren't players)

  // Chat reaches everyone, including people watching
  // (the log and chat are a drawer from the Log & chat button; while it's closed, new lines pop up briefly)
  await expect(b.locator("#chatIn")).toBeHidden();
  await b.click("#logBtn"); await b.fill("#chatIn", "good luck"); await b.press("#chatIn", "Enter");
  for (const p of [a, c]) await expect(p.locator("#log li.chat").last()).toHaveText(/Rick:good luck$/);
  await expect(a.locator("#feed li.chat").last()).toHaveText(/Rick:good luck$/);
  await expect(a.locator("#logNew")).toBeVisible();
  await c.click("#logBtn"); await c.fill("#chatIn", "have fun"); await c.click("#chatForm button");
  await expect(a.locator("#log li.chat").last()).toHaveText(/Sam:have fun$/);
  await expect(a.locator("#feed li", { hasText:"Rick:good luck" })).toHaveCount(0, { timeout:10000 });  // (gone after a few seconds)
  await a.click("#logBtn"); await expect(a.locator("#logNew")).toBeHidden(); await expect(a.locator("#feed li")).toHaveCount(0);
  for (const p of [a, b, c]) await p.click("#panelClose");

  // A game: Sam watches the cards arrive
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game" }).click();  // (house rules first)
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  await expect(c.locator(".modal")).toBeHidden();
  await a.locator("#hand .card").first().dblclick();
  await expect(opp(c, "Luke").locator(".obf .card")).toHaveCount(1);

  // Rick's connection drops (every WebRTC link of his closes, as when the internet cuts out); it comes back by itself
  await b.evaluate(() => window.__pcs.forEach(pc => pc.close()));
  await expect(opp(a, "Rick").locator(".badge.away")).toHaveText("Reconnecting...", { timeout:15000 });
  await expect(opp(a, "Rick").locator(".badge.away")).toHaveCount(0, { timeout:30000 });
  await b.locator("#hand .card").first().dblclick();
  await expect(opp(a, "Rick").locator(".obf .card")).toHaveCount(1, { timeout:10000 });
  await expect(opp(c, "Rick").locator(".obf .card")).toHaveCount(1, { timeout:30000 });

  // A new game: just a check first, and nothing about who won is asked or kept
  await a.click("#startBtn");
  await expect(a.locator(".modal-card h2")).toHaveText("Start a new game?");
  await a.locator(".modal").getByRole("button", { name:"Start a new game", exact:true }).click();
  // (each player is asked: the same deck or a new one; both keep theirs)
  for (const p of [a, b]) { await p.locator(".modal").getByRole("button", { name:/^Same deck/ }).click(); await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click(); }
  await expect(a.locator("#statsBtn")).toHaveCount(0);

  // On a phone: nothing scrolls sideways, and the log and chat open from the Log button
  await a.setViewportSize({ width:390, height:844 });
  // (once the page has had its resize: the table turns from the long table into the phone layout on that event)
  await expect.poll(() => a.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(a.locator("#chatIn")).toBeHidden();
  await a.click("#logBtn");
  await expect(a.locator("#chatIn")).toBeVisible();
  await a.click("#panelClose");
  await expect(a.locator("#chatIn")).toBeHidden();
  expect([...a.errors, ...b.errors, ...c.errors]).toEqual([]);
  await browser.close();
});
