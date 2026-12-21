import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { launchBrowser, newPlayer, tool } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const felt = page => page.evaluate(() => {
  const v = document.querySelector("#feltLayer video"), i = document.querySelector("#feltLayer img");
  return { src:v ? (v.currentSrc || [...v.querySelectorAll("source")].map(s => s.src).join(" ")) : i?.src || "", muted:v ? v.muted : null, loop:v?.loop ?? null,
    playing:v ? !v.paused && v.currentTime > 0 : null, shown:!!document.querySelector("#feltLayer") && getComputedStyle(document.querySelector("#feltLayer")).display !== "none" };
});
const join = async (p, name, room = "") => {
  await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
  await p.fill("#nameIn", name); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "60 Gamma Card"); await p.click("#joinBtn");
  await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
};

test("digital table: the table felt can be a muted 60 fps looping clip from the library, only on your screen, darkened, and back to green", async () => {
  test.setTimeout(90000);
  const browser = await launchBrowser(); const [a, b] = [await newPlayer(browser), await newPlayer(browser)];
  await join(a, "Luke"); const room = new URL(a.url()).searchParams.get("room"); await join(b, "Rick", room);
  await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  expect((await felt(a)).src).toBe("");
  // The library: six clips, each a 60 fps video with no sound track (checked from the files)
  await tool(a, "#feltBtn");
  const picks = a.locator(".modal .matpick"); await expect(picks).toHaveCount(7);
  for (const k of await picks.evaluateAll(bs => bs.map(b => b.dataset.felt).filter(k => k !== "felt")))
    for (const ext of ["webm", "mp4"]) expect((await a.request.get(`${BASE}/felts/${k}.${ext}`)).ok()).toBe(true);
  await a.locator(".modal .matpick", { hasText:"Aurora" }).click();
  await expect.poll(() => felt(a)).toMatchObject({ muted:true, loop:true, shown:true });
  expect((await felt(a)).src).toContain("felts/aurora.");
  await expect.poll(async () => (await felt(a)).playing, { timeout:10000 }).toBe(true);
  // Only on your screen: Rick's table is still green
  expect((await felt(b)).src).toBe("");
  // Darker, remembered after a reload
  await tool(a, "#feltBtn"); await a.locator(".modal input[aria-label='Darken']").fill("60");
  await expect.poll(() => a.evaluate(() => getComputedStyle(document.querySelector("#play")).getPropertyValue("--feltdim").trim())).toBe("0.6");
  await a.locator(".modal").getByRole("button", { name:"Close", exact:true }).click();
  await a.reload(); await join(a, "Luke");
  expect((await felt(a)).src).toContain("felts/aurora.");
  if (process.env.SHOT) { await a.waitForTimeout(500); await a.screenshot({ path:`${process.env.SHOT}-felt.png` }); }
  // Back to the green felt
  await tool(a, "#feltBtn"); await a.locator(".modal .matpick", { hasText:"Green felt" }).click();
  await expect.poll(async () => (await felt(a)).src).toBe("");
  await browser.close();
});

test("digital table: search GIPHY for a felt: trending first, a search, and the clip plays muted (GIPHY stood in for here)", async () => {
  test.setTimeout(90000);
  const browser = await launchBrowser(); const a = await newPlayer(browser);
  const clip = fs.readFileSync(path.join(import.meta.dirname, "../../felts/ocean.webm"));
  const asked = [];
  await a.route("https://api.giphy.com/**", r => {
    const u = new URL(r.request().url()); asked.push(u.pathname + "?" + u.searchParams.get("q"));
    if (u.searchParams.get("api_key") !== "abcdefghijklmnopqrstuvwx12345678") return r.fulfill({ status:401, body:"{}" });
    const g = n => ({ title:`GIF ${n}`, images:{ fixed_width_downsampled:{ url:`${BASE}/card-back.jpg?${n}` }, original:{ url:`https://media.giphy.example/${n}.gif`, mp4:`https://media.giphy.example/${n}.webm` } } });
    return r.fulfill({ contentType:"application/json", body:JSON.stringify({ data:u.pathname.endsWith("trending") ? [g(1), g(2), g(3)] : [g(7), g(8)] }) });
  });
  await a.route("https://media.giphy.example/**", r => r.fulfill({ contentType:"video/webm", body:clip }));
  await join(a, "Luke");
  // No key yet: it asks for one; a wrong one is turned down
  await tool(a, "#feltBtn");
  await a.fill(".modal input[aria-label='GIPHY API key']", "wrongkeywrongkey0000"); await a.locator(".modal").getByRole("button", { name:"Save key" }).click();
  await expect(a.locator(".modal")).toContainText("didn't accept that API key");
  await a.fill(".modal input[aria-label='GIPHY API key']", "abcdefghijklmnopqrstuvwx12345678"); await a.locator(".modal").getByRole("button", { name:"Save key" }).click();
  await expect(a.locator(".modal .gifgrid button")).toHaveCount(3); await expect(a.locator(".modal")).toContainText("POWERED BY GIPHY");
  await a.fill(".modal input[aria-label='Search GIPHY']", "rain"); await a.keyboard.press("Enter");
  await expect(a.locator(".modal .gifgrid button")).toHaveCount(2);
  expect(asked.at(-1)).toBe("/v1/gifs/search?rain");
  await a.locator(".modal .gifgrid button").first().click();
  await expect.poll(() => felt(a)).toMatchObject({ muted:true, loop:true });
  expect((await felt(a)).src).toBe("https://media.giphy.example/7.webm");
  await expect.poll(async () => (await felt(a)).playing, { timeout:10000 }).toBe(true);
  // The key is remembered: next time it goes straight to trending
  await tool(a, "#feltBtn"); await expect(a.locator(".modal .gifgrid button")).toHaveCount(3);
  await browser.close();
});
