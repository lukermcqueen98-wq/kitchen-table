import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

test("Commander on the digital table: everyone sees the commander damage each player has taken, in the tracker", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(), ps = []; let room = "";
  for (const name of ["Luke", "Rick", "Sam"]) {
    const p = await newPlayer(browser); ps.push(p);
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", name); await p.selectOption("#fmtSel", "cmdr");
    await p.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest"); await p.click("#joinBtn");
    await expect(p.locator(".modal-card h2")).toHaveText("Who is your commander?", { timeout:15000 });
    await p.locator(".modal").getByRole("button", { name:"Done", exact:true }).click();
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  const [luke, rick, sam] = ps;
  // (each player's first line at the table says their commander, the deck's bracket and its colors; Gamma Card is green and blue)
  await expect(luke.locator("#log")).toContainText("Rick sat down with Gamma Card (Bracket 2, blue, green).", { timeout:15000 });
  for (const p of ps) await expect(p.locator(".opp")).toHaveCount(2, { timeout:30000 });
  // The tracker sits where the card viewer was (or slides out from the right edge on a smaller screen)
  const track = async p => { if (await p.locator("#cmdTab").isVisible() && !(await p.evaluate(() => document.body.classList.contains("cmd-open")))) await p.click("#cmdTab"); return p.locator("#cmdTrack"); };
  const view = async (p, name) => (await track(p)).getByRole("button", { name, exact:true }).click();
  for (const p of ps) await expect(p.locator("#zoom")).toBeHidden();
  // You: each other player's commander, none taken yet
  let t = await track(luke);
  await expect(t.locator(".ct-row")).toHaveCount(2); await expect(t.locator(".ct-row .ct-n")).toHaveText(["0", "0"]);
  await expect(t.locator(".ct-row .ct-who small")).toHaveText(["Rick", "Sam"]);
  await view(luke, "Everyone"); await expect(t.locator(".ct-pl")).toHaveCount(3); await expect(t.locator(".ct-chip")).toHaveCount(0);
  // Rick has taken 5 from Sam's commander and 18 from Luke's (his own counters)
  await rick.evaluate(() => { const cz = s => ktPlay.players[s].cz[0].iid; ktPlay.me.cmd[`3:${cz(3)}`] = 5; ktPlay.me.cmd[`1:${cz(1)}`] = 18; ktPlay.changed(); });
  // Luke sees it under Everyone: 5 from Sam's commander, 18 from his own, red as it's close to 21, and a warning
  const chip = (p, label) => p.locator(`#cmdTrack .ct-chip[title^="${label}"]`);
  await expect(chip(luke, "Rick took 5 from Sam's Gamma Card")).toContainText("5", { timeout:15000 });
  await expect(chip(luke, "Rick took 18 from your Gamma Card")).toHaveClass(/danger/);
  await expect(t.locator(".ct-warn")).toHaveText(["⚠ Rick has taken 18 from your Gamma Card"]);
  // ...and so does Sam
  await view(sam, "Everyone");
  await expect(chip(sam, "Rick took 18 from Luke's Gamma Card")).toContainText("18", { timeout:15000 });
  await expect(chip(sam, "Rick took 5 from your Gamma Card")).toContainText("5");
  await expect(luke.locator(".opp .ocmd")).toHaveCount(0);  // (not on the mats at the long table)
  // Luke changes his own with + under You: it changes his life too, and everyone sees it
  await view(luke, "You");
  const more = t.getByRole("button", { name:"One more: commander damage from Sam's Gamma Card" });
  await more.click(); await expect(t.locator(".ct-row .ct-n").nth(1)).toHaveText("1"); await more.click();
  await expect(luke.locator("#lifeOut")).toHaveText("38");
  await view(rick, "Everyone");
  await expect(chip(rick, "Luke took 2 from Sam's Gamma Card")).toContainText("2", { timeout:15000 });
  // (his own numbers under Everyone are a click away from changing too)
  await view(luke, "Everyone");
  await chip(luke, "You took 2 from Sam's Gamma Card").click();
  await luke.locator(".modal").getByRole("button", { name:"One less" }).click(); await luke.locator(".modal").getByRole("button", { name:"One less" }).click();
  await luke.locator(".modal").getByRole("button", { name:"Done" }).click();
  await expect(luke.locator("#lifeOut")).toHaveText("40");
  await expect(chip(rick, "Luke took")).toHaveCount(0, { timeout:15000 });  // (back to none)
  await luke.screenshot({ path:`${process.env.SHOT_DIR || "test-results"}/commander-damage.png` }).catch(() => {});
  for (const p of ps) expect(p.errors).toEqual([]);
  await browser.close();
});
