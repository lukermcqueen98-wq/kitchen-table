import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const ktp = (page, fn, arg) => page.evaluate(fn, arg);

test("digital table: commander tax in steps of 2 from the command zone's right-click menu, in the log; and the pointer's click, hold and drag touches", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(); const [a, b] = [await newPlayer(browser), await newPlayer(browser)];
  let room = "";
  for (const [i, p] of [a, b].entries()) {
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", ["Luke", "Rick"][i]); await p.selectOption("#fmtSel", "cmdr");
    await p.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest"); await p.click("#joinBtn");
    await p.locator(".modal").getByRole("button", { name:"Done", exact:true }).click();
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  const cmdr = a.locator("#czone .card").first(), tax = () => ktp(a, () => ktPlay.me.zones.cz[0].tax || 0);
  // Right-click the commander: +2 twice, then -2
  await cmdr.click({ button:"right" });
  await expect(a.getByRole("menuitem", { name:/Commander tax −2/ })).toHaveCount(0);  // (no tax yet: nothing to take off)
  await a.getByRole("menuitem", { name:"Commander tax +2 (to {2})" }).click();
  expect(await tax()).toBe(1);
  await expect(cmdr.locator(".tax")).toHaveText("Tax +2");
  await expect(a.locator("#log")).toContainText("You set the commander tax on Gamma Card to {2}.");
  await expect(b.locator("#log")).toContainText("Luke set the commander tax on Gamma Card to {2}.");
  await cmdr.click({ button:"right" }); await a.getByRole("menuitem", { name:"Commander tax +2 (to {4})" }).click();
  await expect(cmdr.locator(".tax")).toHaveText("Tax +4");
  await cmdr.click({ button:"right" }); await a.getByRole("menuitem", { name:"Commander tax −2 (to {2})" }).click();
  await expect(cmdr.locator(".tax")).toHaveText("Tax +2");
  // The command zone itself (not on the card): the same, for the commander wherever it is now
  await ktp(a, () => ktPlay.move(ktPlay.me.zones.cz[0].iid, "bf"));
  await expect(a.locator("#czone .card")).toHaveCount(0);
  await a.locator("#czone").click({ button:"right" });
  await a.getByRole("menuitem", { name:"Reset commander tax (to {0})" }).click();
  expect(await ktp(a, () => ktPlay.me.zones.bf.find(c => c.cmdr).tax || 0)).toBe(0);
  await expect(a.locator("#log")).toContainText("You set the commander tax on Gamma Card to {0}.");
  // The pointer: a burst where you click, a ring while the button is held, gone when it's let go. Game › Animations
  // decides, not the computer's reduce-motion setting (with it on, the site's other animations still run, so these do too)
  await a.emulateMedia({ reducedMotion:"reduce" });
  await a.mouse.move(300, 300); await a.mouse.down();
  await expect(a.locator("#cfx .ring").first()).toBeVisible(); await expect(a.locator("#cfx .hold")).toBeVisible();
  await a.mouse.up();
  await expect(a.locator("#cfx .hold")).toHaveCount(0);
  await expect(a.locator("#cfx i")).toHaveCount(0, { timeout:3000 });  // (the burst fades and is cleared away)
  // Dragging a card leaves a trail of sparks
  const card = a.locator("#bf .card").first(), r = await card.boundingBox();
  await a.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await a.mouse.down();
  await a.mouse.move(r.x + r.width / 2 + 160, r.y + r.height / 2 + 60, { steps:12 });
  await expect(a.locator("#cfx .hold.dragging")).toHaveCount(1); await expect(a.locator("#cfx .trail")).not.toHaveCount(0);
  await a.mouse.up();
  await browser.close();
});
