import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const step = (page, n) => page.locator(`.lstep[data-step="${n}"]`);

test("digital table: the lobby one step at a time (name, host or join, a deck from the gallery)", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser();
  const [a, b] = [await newPlayer(browser), await newPlayer(browser)];
  for (const p of [a, b]) {
    await p.goto(`${BASE}/play.html?kt-test&steps`);
    await p.evaluate(() => localStorage.setItem("kt-dig-decks", JSON.stringify({ Elves:"30 Gamma Card\n30 Forest" })));
    await p.reload();
  }

  // Luke hosts: step 1 asks his name, step 2 is Host by default, step 3 shows his saved deck as a tile
  await expect(step(a, 1)).toBeVisible(); await expect(step(a, 2)).toBeHidden(); await expect(step(a, 3)).toBeHidden();
  await a.fill("#nameIn", "Luke");
  await a.getByRole("button", { name:"Next: the table" }).click();
  await expect(step(a, 2)).toBeVisible(); await expect(step(a, 1)).toBeHidden();
  await expect(a.locator("#hostPick")).toHaveAttribute("aria-checked", "true");
  await a.selectOption("#fmtSel", "sixty");
  await a.click("#toDeck");
  await expect(step(a, 3)).toBeVisible();
  await expect(a.locator("#deckGallery .dtile")).toHaveCount(2);  // (Elves, and New deck)
  // The lobby has its logo, and each saved deck's art can be any card in it: pick Forest for Elves, and it's kept
  await expect(a.locator(".lhead .logo")).toBeVisible();
  const elvesArt = () => a.locator("#deckGallery .dwrap", { hasText:"Elves" }).locator(".art").evaluate(e => decodeURIComponent(e.style.backgroundImage));
  await expect.poll(elvesArt).toContain("exact=Gamma Card");
  await a.locator("#deckGallery .dwrap", { hasText:"Elves" }).hover();
  await a.getByRole("button", { name:"Change the art for Elves" }).click();
  await expect(a.locator(".modal-card h2")).toHaveText("Art for Elves");
  await expect(a.locator(".modal .artpick span")).toHaveText(["Gamma Card", "Forest"]);
  await a.locator(".modal .artpick", { hasText:"Forest" }).click();
  await expect.poll(elvesArt).toContain("exact=Forest");
  expect(await a.evaluate(() => JSON.parse(localStorage.getItem("kt-dig-thumbs")))).toEqual({ Elves:"Forest" });
  await a.locator("#deckGallery .dtile", { hasText:"Elves" }).click();
  await expect(a.locator("#deckGallery .dtile.on")).toContainText("60 cards");
  await expect(a.locator("#readyList")).toContainText("Luke");
  await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  const room = new URL(a.url()).searchParams.get("room");

  // Rick picks Join: sitting down with no code asks for one; a pasted invite link becomes its code
  await b.fill("#nameIn", "Rick");
  await b.getByRole("button", { name:"Next: the table" }).click();
  await b.click("#joinPick");
  await expect(b.locator("#joinPick")).toHaveAttribute("aria-checked", "true");
  await b.click("#joinBtn");
  await expect(b.locator("#lobbyErr")).toHaveText("Type your friend's table code, or pick Host a new table.");
  await expect(b.locator("#lobby")).toBeVisible();
  await b.fill("#roomIn", `${BASE}/play.html?room=${room}`);
  await expect(b.locator("#roomIn")).toHaveValue(room);
  await b.selectOption("#fmtSel", "sixty");
  await b.click("#toDeck");
  await b.locator("#deckGallery .dtile", { hasText:"Elves" }).click();
  await b.click("#joinBtn");
  await expect(b.locator("#table")).toBeVisible({ timeout:15000 });
  await expect(a.locator(".opp", { hasText:"Rick" })).toHaveCount(1, { timeout:20000 });
  expect([...a.errors, ...b.errors]).toEqual([]);
  await browser.close();
});

test("digital table: each saved Commander deck's tile shows its bracket, and its art comes from the printing listed", async () => {
  test.setTimeout(90000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser);
  // (the exact printing's art: Gamma Card, collector number 2 in the stand-in set)
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await a.route(/api\.scryfall\.com\/cards\/tst\/2\?format=image/, r => r.fulfill({ status:200, contentType:"image/png", body:png }));
  await a.goto(`${BASE}/play.html?kt-test&steps`);
  await a.evaluate(() => localStorage.setItem("kt-dig-decks", JSON.stringify({
    Gamma:"Commander\n1 Gamma Card (tst) 2\n\nDeck\n1 Sol Ring\n98 Forest",
    Study:"Commander\n1 Gamma Card\n\nDeck\n1 Rhystic Study\n98 Forest",
    Elves:"30 Gamma Card\n30 Forest" })));
  await a.reload();
  await a.fill("#nameIn", "Luke");
  await a.getByRole("button", { name:"Next: the table" }).click();
  await a.click("#toDeck");
  const tile = n => a.locator(`#deckGallery .dwrap[data-deck="${n}"]`);
  // Worked out in the background without picking either deck: no Game Changers is Bracket 2, Rhystic Study makes it 3
  await expect(tile("Gamma").locator(".bkbadge")).toHaveText("Bracket 2", { timeout:20000 });
  await expect(tile("Study").locator(".bkbadge")).toHaveText("Bracket 3", { timeout:20000 });
  await expect(tile("Study").locator(".bkbadge")).toHaveAttribute("title", /Rhystic Study/);
  await expect(tile("Elves").locator(".bkbadge")).toHaveCount(0);  // (a 60-card deck has no bracket)
  // The art is the listed printing, by set and collector number (not whichever printing of the set Scryfall picks)
  await expect.poll(() => tile("Gamma").locator(".art").evaluate(e => e.style.backgroundImage)).toContain("/cards/tst/2?format=image&version=art_crop");
  // Kept with the list: after a reload it's there straight away; editing the list works it out again
  expect(Object.keys(await a.evaluate(() => JSON.parse(localStorage.getItem("kt-dig-brackets"))))).toEqual(["Gamma", "Study"]);
  await a.evaluate(() => { const d = JSON.parse(localStorage.getItem("kt-dig-decks")); d.Gamma = d.Gamma.replace("1 Sol Ring", "1 Rhystic Study"); localStorage.setItem("kt-dig-decks", JSON.stringify(d)); });
  await a.reload();
  await a.fill("#nameIn", "Luke");
  await a.getByRole("button", { name:"Next: the table" }).click();
  await a.click("#toDeck");
  await expect(tile("Study").locator(".bkbadge")).toHaveText("Bracket 3");
  await expect(tile("Gamma").locator(".bkbadge")).toHaveText("Bracket 3", { timeout:20000 });
  expect(a.errors).toEqual([]);
  await browser.close();
});
