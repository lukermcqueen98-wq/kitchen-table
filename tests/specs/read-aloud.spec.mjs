import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

// A stand-in for the browser's speech engine: a few voices (one robotic, one "Natural"), and each line takes 400ms to say
const fakeSpeech = () => {
  const voices = [{ name:"Fred (compact)", lang:"en-US" }, { name:"Microsoft David - English (United States)", lang:"en-US" },
    { name:"Microsoft Aria Online (Natural) - English (United States)", lang:"en-US" }, { name:"Thomas", lang:"fr-FR" }];
  window.spoken = []; let talking = false;
  window.SpeechSynthesisUtterance = function(text){ this.text = text; };
  Object.defineProperty(window, "speechSynthesis", { value:{
    getVoices:() => voices, cancel(){ talking = false; },
    speak(u){ window.spoken.push({ text:u.text, voice:u.voice?.name, overlap:talking }); talking = true; setTimeout(() => { talking = false; u.onend?.(); }, 400); } } });
};

test("Read aloud: other players' chat, one message at a time, in the most natural voice", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser), b = await newPlayer(browser);
  await a.addInitScript(fakeSpeech);
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", "60 Gamma Card"); await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  const room = new URL(a.url()).searchParams.get("room"); await settle(a);
  await b.goto(`${BASE}/play.html?kt-test&room=${room}`);
  await b.fill("#nameIn", "Rick"); await b.selectOption("#fmtSel", "sixty"); await b.fill("#deckIn", "60 Gamma Card"); await b.click("#joinBtn");
  await expect(a.locator(".opp", { hasText:"Rick" })).toBeVisible({ timeout:15000 });
  // Off at first: nothing is read
  await expect(a.locator("#ttsBtn")).toHaveText("Read aloud: Off", { useInnerText:false });
  // (the chat box is in the log panel: opened on both screens)
  for (const p of [a, b]) await p.click("#logBtn");
  const chat = async (p, t) => { await p.fill("#chatIn", t); await p.press("#chatIn", "Enter"); };
  await chat(b, "hello there"); await expect(a.locator("#log")).toContainText("hello there", { timeout:15000 });
  expect(await a.evaluate(() => window.spoken.length)).toBe(0);
  // Turned on (Table menu): it says so, in the "Natural" voice
  await a.evaluate(() => document.querySelector("#ttsBtn").click());
  await expect(a.locator("#ttsBtn")).toHaveText("Read aloud: On", { useInnerText:false });
  await expect.poll(() => a.evaluate(() => window.spoken.map(x => x.text))).toEqual(["Read aloud is on."]);
  expect(await a.evaluate(() => window.spoken[0].voice)).toBe("Microsoft Aria Online (Natural) - English (United States)");
  // Several chats at once: each is read after the one before has finished, never over it
  for (const t of ["one", "two", "three"]) await chat(b, t);
  await expect.poll(() => a.evaluate(() => window.spoken.map(x => x.text)), { timeout:15000 }).toEqual(["Read aloud is on.", "Rick says: one", "Rick says: two", "Rick says: three"]);
  expect(await a.evaluate(() => window.spoken.some(x => x.overlap))).toBe(false);
  // Your own chat isn't read to you
  await chat(a, "my own words"); await a.waitForTimeout(800);
  expect(await a.evaluate(() => window.spoken.some(x => /my own words/.test(x.text)))).toBe(false);
  // Off again: stops, and nothing more is read (kept for next time)
  await a.evaluate(() => document.querySelector("#ttsBtn").click());
  await chat(b, "anyone?"); await expect(a.locator("#log")).toContainText("anyone?", { timeout:15000 }); await a.waitForTimeout(600);
  expect(await a.evaluate(() => window.spoken.some(x => /anyone/.test(x.text)))).toBe(false);
  expect(await a.evaluate(() => localStorage.getItem("kt-dig-tts"))).toBe("0");
  await browser.close();
});
