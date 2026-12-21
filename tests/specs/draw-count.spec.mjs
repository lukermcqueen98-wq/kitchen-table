import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

test("digital table: a count of the cards you've drawn this turn, under the land count, that everyone sees and that starts over each turn", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(); const [a, b] = [await newPlayer(browser), await newPlayer(browser)];
  let room = "";
  for (const [i, p] of [a, b].entries()) {
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", ["Luke", "Rick"][i]); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "30 Gamma Card\n30 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  // The opening hand isn't a draw
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  const chip = a.locator("#drawChip"); await expect(chip).toHaveText("Drawn 0");
  // Right under the land count (shown when the side panel has room)
  await a.setViewportSize({ width:1920, height:1080 }); await expect(a.locator("#landChip")).toBeVisible(); await expect(chip).toBeVisible();
  if (process.env.SHOT) await a.screenshot({ path:`${process.env.SHOT}-draw.png` });
  // (measured once the chips' count-change pulse is over: both lined up on the right, the draw count below)
  await expect.poll(async () => { const [l, d] = [await a.locator("#landChip").boundingBox(), await chip.boundingBox()]; return d.y > l.y + l.height - 1 && Math.abs(d.x + d.width - (l.x + l.width)) < 4; }, { timeout:5000 }).toBe(true);
  // Draw (a double-click on the library), then drag the top card of the library into the hand: 2
  await a.locator("#libPile").dblclick(); await expect(chip).toHaveText("Drawn 1");
  await a.evaluate(() => ktPlay.move(ktPlay.me.zones.lib[0].iid, "hand")); await expect(chip).toHaveText("Drawn 2");
  // (a card searched for from deeper in the library isn't a draw)
  await a.evaluate(() => ktPlay.move(ktPlay.me.zones.lib[5].iid, "hand")); await expect(chip).toHaveText("Drawn 2");
  // Rick sees it on Luke's plate
  await expect(b.locator(".opp .ocount.drawn")).toHaveText("Drawn 2", { timeout:10000 });
  // (styled the same as the land count beside it)
  await b.waitForTimeout(600);
  const [fl, fd] = await b.evaluate(() => [".opp .ocount.lands", ".opp .ocount.drawn"].map(q => { const c = getComputedStyle(document.querySelector(q)); return [c.fontSize, c.borderTopWidth, c.paddingLeft].join(" "); }));
  expect(fd).toBe(fl);
  // Each turn starts over: Luke's turn passes to Rick, and back
  const who = await a.evaluate(() => ktPlay.table.turnSeat === ktPlay.mySeat);
  if (who) await a.locator("#nextTurn").click(); else { await b.locator("#nextTurn").click(); await expect(chip).toHaveText("Drawn 0"); await a.locator("#libPile").dblclick(); await expect(chip).toHaveText("Drawn 1"); await a.locator("#nextTurn").click(); }
  await expect.poll(() => b.evaluate(() => ktPlay.table.turnSeat === ktPlay.mySeat)).toBe(true);
  await b.locator("#nextTurn").click();
  await expect(chip).toHaveText("Drawn 0");
  await browser.close();
});
