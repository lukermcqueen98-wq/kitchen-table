import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

test("mics start off when you sit down, and the button turns yours on", async () => {
  const browser = await launchBrowser();
  const b = await newPlayer(browser, { mediaOff:true });
  await b.goto(`${BASE}/play.html?kt-test`);
  await b.fill("#nameIn", "Rick"); await b.selectOption("#fmtSel", "sixty"); await b.fill("#deckIn", "60 Forest"); await b.click("#joinBtn");
  await expect(b.locator("#table")).toBeVisible({ timeout:15000 });
  await expect(b.locator("#micBtn")).toHaveText("Mic muted");
  await b.click("#micBtn");
  await expect(b.locator("#micBtn")).toHaveText("Mic on");
  expect(b.errors).toEqual([]);
  await browser.close();
});
