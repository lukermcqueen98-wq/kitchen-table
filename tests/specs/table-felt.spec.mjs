import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, tool } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const feltBg = page => page.evaluate(() => getComputedStyle(document.querySelector("#play"), "::before").backgroundImage);

test("digital table: the table felt can be a looping GIF from the library (silent, only on your screen), darkened, and back to green", async () => {
  test.setTimeout(90000);
  const browser = await launchBrowser(); const [a, b] = [await newPlayer(browser), await newPlayer(browser)];
  let room = "";
  for (const [i, p] of [a, b].entries()) {
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", ["Luke", "Rick"][i]); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "60 Gamma Card"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) room = new URL(p.url()).searchParams.get("room");
  }
  await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  expect(await feltBg(a)).not.toContain(".gif");
  // The library: every GIF in it is there and loads
  await tool(a, "#feltBtn");
  const picks = a.locator(".modal .matpick"); await expect(picks).toHaveCount(7);
  for (const k of await picks.evaluateAll(bs => bs.map(b => b.dataset.felt).filter(k => k !== "felt")))
    expect((await a.request.get(`${BASE}/felts/${k}.gif`)).headers()["content-type"]).toBe("image/gif");
  await a.locator(".modal .matpick", { hasText:"Aurora" }).click();
  await expect.poll(() => feltBg(a)).toContain("felts/aurora.gif");
  // (a GIF is a picture: it can't make a sound, and nothing that plays sound is added)
  expect(await a.locator("#play video, #play audio").count()).toBe(0);
  // Only on your screen: Rick's table is still green
  expect(await feltBg(b)).not.toContain(".gif");
  // Darker, remembered after a reload
  await tool(a, "#feltBtn"); await a.locator(".modal input[aria-label='Darken']").fill("60");
  await expect.poll(() => a.evaluate(() => getComputedStyle(document.querySelector("#play")).getPropertyValue("--feltdim").trim())).toBe("0.6");
  await a.locator(".modal").getByRole("button", { name:"Close", exact:true }).click();
  await a.reload();
  await expect.poll(() => a.evaluate(() => getComputedStyle(document.querySelector("#play")).getPropertyValue("--feltpic"))).toContain("felts/aurora.gif");
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", "60 Gamma Card"); await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 }); await expect.poll(() => feltBg(a)).toContain("felts/aurora.gif");
  if (process.env.SHOT) await a.screenshot({ path:`${process.env.SHOT}-felt.png` });
  // Back to the green felt
  await tool(a, "#feltBtn"); await a.locator(".modal .matpick", { hasText:"Green felt" }).click();
  await expect.poll(() => feltBg(a)).not.toContain(".gif");
  await browser.close();
});
