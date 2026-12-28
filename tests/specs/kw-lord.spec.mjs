import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

// Gamma Card is a 3/4 creature in the test cards; Sol Ring is an artifact
const DECK = `12 Gamma Card
4 Sol Ring
14 Forest`;
const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const fetchTo = (page, name, zone) => ktp(page, ([name, zone]) => { const c = ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === name); ktPlay.move(c.iid, zone); delete c.etb; return c.iid; }, [name, zone]);
const button = (page, name) => page.locator(".modal").getByRole("button", { name, exact:true }).click();

test("key terms a card gives your creatures while it's out: on every creature it reaches, for everyone, gone when it leaves", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser, { oneByOne:true }), b = await newPlayer(browser, { oneByOne:true });
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", DECK); await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  const room = new URL(a.url()).searchParams.get("room"); await settle(a);
  await b.goto(`${BASE}/play.html?kt-test&room=${room}`);
  await b.fill("#nameIn", "Rick"); await b.selectOption("#fmtSel", "sixty"); await b.fill("#deckIn", DECK); await b.click("#joinBtn");
  await expect(a.locator(".opp", { hasText:"Rick" })).toBeVisible({ timeout:15000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game" }).click();
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();

  const lord = await fetchTo(a, "Gamma Card", "bf"), x = await fetchTo(a, "Gamma Card", "bf"), ring = await fetchTo(a, "Sol Ring", "bf");
  const tags = iid => a.locator(`#bf .card[data-iid="${iid}"] .kwtags`), theirs = iid => b.locator(`.opp .obf .card[data-iid="${iid}"] .kwtags`);
  // From the Key terms section of the card's panel: Flying and Vigilance to all your other creatures
  await a.locator(`#bf .card[data-iid="${lord}"]`).click({ button:"right" });
  await a.locator(".modal .cp-kwa").getByRole("button", { name:"Give your creatures key terms while this is out..." }).click();
  for (const n of ["Flying", "Vigilance"]) await a.locator(".modal").getByRole("button", { name:n, exact:true }).click();
  await button(a, "Save");
  await expect(a.locator(".modal .cp-kwa")).toContainText("Gives your other creatures Flying, Vigilance");
  await button(a, "Close");
  await expect(tags(x)).toContainText("Flying"); await expect(tags(x)).toContainText("Vigilance");
  await expect(tags(x).locator("span").first()).toHaveAttribute("title", /from Gamma Card/);
  await expect(tags(lord)).toHaveCount(0);   // (not itself, unless ticked)
  await expect(tags(ring)).toHaveCount(0);   // (only creatures)
  await expect(a.locator("#log")).toContainText("You set Gamma Card to give your other creatures Flying, Vigilance for as long as it's out.");
  await expect(b.locator("#log")).toContainText("Luke set Gamma Card to give their other creatures Flying, Vigilance for as long as it's out.", { timeout:15000 });
  // Everyone sees them on the cards
  await expect(theirs(x)).toContainText("Flying", { timeout:15000 });
  // They aren't the creature's own: its own list stays empty
  expect(await ktp(a, iid => ktPlay.me.zones.bf.find(c => c.iid === iid).kw || null, x)).toBe(null);
  // A creature that comes in later has them too; the panel shows where they come from
  const z = await fetchTo(a, "Gamma Card", "bf"); await expect(tags(z)).toContainText("Flying");
  await a.locator(`#bf .card[data-iid="${z}"]`).click({ button:"right" });
  await expect(a.locator(".modal .cp-kw", { hasText:"Flying" })).toContainText("(from Gamma Card)"); await button(a, "Close");
  // The giver leaves: they're gone, on both screens
  await ktp(a, iid => ktPlay.move(iid, "gy"), lord);
  await expect(tags(x)).toHaveCount(0); await expect(tags(z)).toHaveCount(0);
  await expect(theirs(x)).toHaveCount(0, { timeout:15000 });
  await browser.close();
});
