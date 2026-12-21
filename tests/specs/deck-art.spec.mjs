import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

test("digital table: a deck's art is the exact printing its list names (set and collector number), unless that number is another card", async () => {
  test.setTimeout(60000);
  const browser = await launchBrowser(), a = await newPlayer(browser);
  // Set ALT: number 0 is a showcase Gamma Card (its art is picture 2), number 7 is some other card, and there's no 8
  await a.route(/api\.scryfall\.com\/cards\/alt\/\d$/, r => {
    const n = /\/alt\/(\d)$/.exec(r.request().url())[1];
    if (n === "0") return r.fulfill({ status:200, contentType:"application/json", body:JSON.stringify({ name:"Gamma Card", set:"alt", collector_number:"0", image_uris:{ art_crop:"https://cards.scryfall.io/art_crop/front/2.png" } }) });
    if (n === "7") return r.fulfill({ status:200, contentType:"application/json", body:JSON.stringify({ name:"Myr Sire", set:"alt", collector_number:"7", image_uris:{ art_crop:"https://cards.scryfall.io/art_crop/front/1.png" } }) });
    return r.fulfill({ status:404, contentType:"application/json", body:"{}" });
  });
  await a.goto(`${BASE}/play.html?kt-test&steps`);
  await a.evaluate(() => localStorage.setItem("kt-dig-decks", JSON.stringify({ Showcase:"1 Gamma Card (ALT) 0\n29 Gamma Card\n30 Forest",
    Wrong:"1 Gamma Card (ALT) 7\n29 Gamma Card\n30 Forest", Missing:"1 Gamma Card (ALT) 8\n29 Gamma Card\n30 Forest" })));
  await a.reload();
  await a.fill("#nameIn", "Luke"); await a.getByRole("button", { name:"Next: the table" }).click();
  await a.selectOption("#fmtSel", "sixty"); await a.click("#toDeck");
  const artOf = n => a.locator("#deckGallery .dwrap", { hasText:n }).locator(".art").evaluate(e => decodeURIComponent(e.style.backgroundImage));
  // The printing the list names: set ALT, collector number 0
  await expect.poll(() => artOf("Showcase"), { timeout:10000 }).toContain("cards.scryfall.io/art_crop/front/2.png");
  // A number that's another card, or no card: not that art, but the card by name (after trying the set)
  for (const n of ["Wrong", "Missing"]) {
    await expect.poll(() => artOf(n), { timeout:10000 }).toContain("cards/named?exact=Gamma Card&format=image&version=art_crop");
    expect(await artOf(n)).not.toContain("front/1.png");
  }
  // The art picker shows the same printing
  await a.locator("#deckGallery .dwrap", { hasText:"Showcase" }).hover();
  await a.getByRole("button", { name:"Change the art for Showcase" }).click();
  await expect(a.locator(".modal .artpick", { hasText:"Gamma Card" }).locator("img")).toHaveAttribute("src", "https://cards.scryfall.io/art_crop/front/2.png");
  await browser.close();
});
