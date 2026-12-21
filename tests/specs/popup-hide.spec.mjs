import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

test("digital table: Hide puts a popup away to see the table, and the button on the table brings it back", async () => {
  test.setTimeout(60000);
  const browser = await launchBrowser(), a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test&dock`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", "30 Gamma Card\n30 Forest"); await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 }); await settle(a);
  await a.click("#startBtn");
  // (a popup at the table, before the game too: Start the game has Hide)
  await expect(a.locator(".modal-card .mhide")).toHaveText("Hide");
  await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  // Keep this hand? Hide it, look at the table, bring it back, and it still works
  await expect(a.locator(".modal-card h2")).toHaveText("Keep this hand?");
  await a.locator(".modal-card .mhide").click();
  await expect(a.locator("#modal")).toBeHidden();
  await expect(a.locator("#peekBtn")).toBeVisible(); await expect(a.locator("#peekBtn")).toHaveText("Show: Keep this hand?");
  await expect(a.locator("#bf")).toBeVisible();
  await a.locator("#peekBtn").click();
  await expect(a.locator("#modal")).toBeVisible(); await expect(a.locator("#peekBtn")).toBeHidden();
  await a.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  await expect(a.locator("#modal")).toBeHidden(); await expect(a.locator("#peekBtn")).toBeHidden();
  // A search of your library: hidden, it's still a search (the badge stays), and it comes back
  await a.locator("#libPile").click({ button:"right" }); await a.getByRole("menuitem", { name:/^Search/ }).first().click();
  await a.locator(".modal-card .mhide").click();
  await expect(a.locator("#libPile")).toHaveClass(/\bsearching\b/);
  await a.locator("#peekBtn").click();
  await expect(a.locator(".modal-card h2")).toHaveText("Search your library");
  await browser.close();
});

test("the lobby's popups have no Hide (there's no table behind them)", async () => {
  const browser = await launchBrowser(), a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test&steps`);
  await a.evaluate(() => localStorage.setItem("kt-dig-decks", JSON.stringify({ Elves:"30 Gamma Card\n30 Forest" })));
  await a.reload();
  await a.fill("#nameIn", "Luke"); await a.getByRole("button", { name:"Next: the table" }).click(); await a.click("#toDeck");
  await a.locator("#deckGallery .dwrap", { hasText:"Elves" }).hover();
  await a.getByRole("button", { name:"Change the art for Elves" }).click();
  await expect(a.locator(".modal-card h2")).toHaveText("Art for Elves");
  await expect(a.locator(".modal-card .mhide")).toHaveCount(0);
  await browser.close();
});
