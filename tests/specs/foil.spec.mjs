import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const ktp = (page, fn, arg) => page.evaluate(fn, arg);

test("digital table: foil (*F*) and etched (*E*) copies in a decklist shine, on every screen, and catch the light where you point", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(); const [a, b] = [await newPlayer(browser), await newPlayer(browser)];
  let room = "";
  for (const [i, p] of [a, b].entries()) {
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", ["Luke", "Rick"][i]); await p.selectOption("#fmtSel", "sixty");
    await p.fill("#deckIn", i ? "30 Gamma Card\n30 Forest" : "4 Gamma Card *F*\n26 Gamma Card\n2 Forest *E*\n28 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  // Exactly the copies the list marked: four foil Gamma Cards and two etched Forests, out of sixty
  const fins = () => ktp(a, () => { const all = Object.values(ktPlay.me.zones).flat(), n = (name, f) => all.filter(c => ktPlay.cards.get(c.id)?.name === name && c.fin === f).length;
    return [n("Gamma Card", "f"), n("Forest", "e"), all.filter(c => c.fin).length, all.length]; });
  expect(await fins()).toEqual([4, 2, 6, 60]);
  expect(await ktp(b, () => Object.values(ktPlay.me.zones).flat().filter(c => c.fin).length)).toBe(0);  // (nothing marked, nothing shines)
  // A foil on the battlefield shines on both screens, and an etched one has its own look
  const iid = await ktp(a, () => { const c = Object.values(ktPlay.me.zones).flat().find(c => c.fin === "f"); const z = Object.keys(ktPlay.me.zones).find(k => ktPlay.me.zones[k].includes(c)); ktPlay.move(c.iid, "bf"); return c.iid; });
  const eid = await ktp(a, () => { const c = Object.values(ktPlay.me.zones).flat().find(c => c.fin === "e"); ktPlay.move(c.iid, "bf"); const d = ktPlay.me.zones.bf.find(x => x.iid === c.iid); d.x = 0.5; d.y = 0.3; ktPlay.changed(); return c.iid; });
  await expect(a.locator(`#bf .card[data-iid="${iid}"]`)).toHaveClass(/\bfoil\b/);
  await expect(a.locator(`#bf .card[data-iid="${iid}"]`)).not.toHaveClass(/\betched\b/);
  await expect(a.locator(`#bf .card[data-iid="${eid}"]`)).toHaveClass(/\betched\b/);
  await expect(b.locator(`.opp .obf .card[data-iid="${iid}"]`)).toHaveClass(/\bfoil\b/, { timeout:15000 });
  await expect(b.locator(`.opp .obf .card[data-iid="${eid}"]`)).toHaveClass(/\betched\b/);
  await expect(a.locator("#bf .card:not(.foil)")).toHaveCount(0);
  // Pointing at it: the light follows the pointer
  // (once it has stopped gliding into place, so the pointer lands on it)
  const card = a.locator(`#bf .card[data-iid="${iid}"]`);
  let prev = ""; await expect.poll(async () => { const b = JSON.stringify(await card.boundingBox()); const same = b === prev; prev = b; return same; }, { intervals:[150], timeout:10000 }).toBe(true);
  const r = await card.boundingBox();
  await a.mouse.move(r.x + r.width * 0.2, r.y + r.height * 0.2); await a.mouse.move(r.x + r.width * 0.25, r.y + r.height * 0.25);
  await expect(card).toHaveClass(/\blit\b/);
  const gx1 = await card.evaluate(e => parseFloat(e.style.getPropertyValue("--gx")));
  await a.mouse.move(r.x + r.width * 0.8, r.y + r.height * 0.8, { steps:3 });
  const gx2 = await card.evaluate(e => parseFloat(e.style.getPropertyValue("--gx")));
  expect(gx2).toBeGreaterThan(gx1 + 30);
  await a.mouse.move(5, 300);
  await expect(card).not.toHaveClass(/\blit\b/);
  // Face down, it's just a card back
  await ktp(a, iid => { ktPlay.me.zones.bf.find(c => c.iid === iid).fd = true; ktPlay.changed(); }, iid);
  await expect(a.locator(`#bf .card[data-iid="${iid}"]`)).not.toHaveClass(/\bfoil\b/);
  await browser.close();
});
