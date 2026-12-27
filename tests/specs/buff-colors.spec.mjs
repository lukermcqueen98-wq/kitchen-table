import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

// Gamma Card is a 3/4 creature in the test cards; here it's green and blue, and a copy of it is red
const DECK = `12 Gamma Card
4 Sol Ring
14 Alpha Card`;
const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const fetchTo = (page, name, zone) => ktp(page, ([name, zone]) => { const c = ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === name); ktPlay.move(c.iid, zone); delete c.etb; return c.iid; }, [name, zone]);
const button = (page, name) => page.locator(".modal").getByRole("button", { name, exact:true }).click();

test("buffs and key terms for your creatures of one or more colors", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", DECK); await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  await settle(a);
  await a.click("#startBtn"); await button(a, "Start the game"); await button(a, "Keep");
  const green = await fetchTo(a, "Gamma Card", "bf"), red = await fetchTo(a, "Gamma Card", "bf"), ring = await fetchTo(a, "Sol Ring", "bf");
  await ktp(a, ([red]) => {
    const g = [...ktPlay.cards.values()].find(k => k.name === "Gamma Card"); g.colors = ["G", "U"];
    ktPlay.cards.set("red-gamma", { ...g, id:"red-gamma", colors:["R"] });
    ktPlay.me.zones.bf.find(c => c.iid === red).id = "red-gamma"; ktPlay.changed();
  }, [red]);
  const pt = iid => a.locator(`#bf .card[data-iid="${iid}"] .pt`), tags = iid => a.locator(`#bf .card[data-iid="${iid}"] .kwtags`);
  await expect(pt(green)).toHaveText("3/4"); await expect(pt(red)).toHaveText("3/4");
  // "Red or white creatures you control get +1/+1": only the red one
  await a.locator(`#bf .card[data-iid="${ring}"]`).click({ button:"right" });
  await a.locator(".modal .cp-aura").getByRole("button", { name:"Buff your creatures while this is out..." }).click();
  for (const c of ["Red", "White"]) await a.locator(".modal").getByRole("button", { name:c, exact:true }).click();
  await button(a, "Save");
  await expect(a.locator(".modal .cp-aura")).toContainText("Gives your other red or white creatures +1/+1");
  await button(a, "Close");
  await expect(pt(red)).toHaveText("4/5"); await expect(pt(green)).toHaveText("3/4");
  await expect(a.locator("#log")).toContainText("Sol Ring gives your other red or white creatures +1/+1");
  // Green creatures have flying (key terms, the same choice of colors)
  await a.locator(`#bf .card[data-iid="${ring}"]`).click({ button:"right" });
  await a.locator(".modal .cp-kwa").getByRole("button", { name:"Give your creatures key terms while this is out..." }).click();
  await a.locator(".modal").getByRole("button", { name:"Flying", exact:true }).click();
  await a.locator(".modal").getByRole("button", { name:"Green", exact:true }).click();
  await button(a, "Save"); await button(a, "Close");
  await expect(tags(green)).toContainText("Flying"); await expect(tags(red)).toHaveCount(0);
  // Colorless: a face-down creature (no colors) gets a colorless-only buff; the others don't
  await ktp(a, ([green]) => { ktPlay.me.zones.bf.find(c => c.iid === green).fd = true; ktPlay.changed(); }, [green]);
  await a.locator(`#bf .card[data-iid="${ring}"]`).click({ button:"right" });
  await a.locator(".modal .cp-aura").getByRole("button", { name:"Change what it gives your creatures..." }).click();
  for (const c of ["Red", "White", "Colorless"]) await a.locator(".modal").getByRole("button", { name:c, exact:true }).click();
  await button(a, "Save"); await button(a, "Close");
  await expect(pt(green)).toHaveText("3/3"); await expect(pt(red)).toHaveText("3/4");  // (a face-down creature is 2/2: +1/+1 makes 3/3)
  await browser.close();
});
