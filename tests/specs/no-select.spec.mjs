import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

test("digital table: dragging across the table and mats highlights nothing, but the log can still be selected", async () => {
  const browser = await launchBrowser(); const a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test&dock`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", "60 Gamma Card"); await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  await a.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  // A drag from the top of the table, across the empty seats' mats and the middle, down onto your own mat
  const t = await a.locator("#play").boundingBox();
  await a.mouse.move(t.x + 20, t.y + 20); await a.mouse.down();
  await a.mouse.move(t.x + t.width * 0.5, t.y + t.height * 0.5, { steps:10 }); await a.mouse.move(t.x + t.width - 30, t.y + t.height - 30, { steps:10 }); await a.mouse.up();
  expect(await a.evaluate(() => String(getSelection()))).toBe("");
  // The log, the chat box and the mats' labels: the log and chat can still be selected and copied, the table can't
  expect(await a.evaluate(() => ["#log", "#chatIn", "#bf", "#play"].map(q => getComputedStyle(document.querySelector(q)).userSelect))).toEqual(["text", "text", "none", "none"]);
  await browser.close();
});
