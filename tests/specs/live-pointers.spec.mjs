import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const fetchTo = (page, name, zone) => ktp(page, ([name, zone]) => { const c = ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === name); ktPlay.move(c.iid, zone); return c.iid; }, [name, zone]);
const center = async loc => { const r = await loc.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const inside = async (loc, [x, y]) => { const r = await loc.boundingBox(); return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height; };

test("digital table: everyone sees each other's pointer live, on the same spot of the same mat, and the card being dragged", async () => {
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
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  // A card on each side, away from the middle of its mat
  const rc = await fetchTo(b, "Gamma Card", "bf"); await ktp(b, iid => { const c = ktPlay.me.zones.bf.find(c => c.iid === iid); c.x = 0.15; c.y = 0.2; ktPlay.changed(); }, rc);
  const lc = await fetchTo(a, "Gamma Card", "bf"); await ktp(a, iid => { const c = ktPlay.me.zones.bf.find(c => c.iid === iid); c.x = 0.6; c.y = 0.15; ktPlay.changed(); }, lc);
  const onA = a.locator(`.opp .obf .card[data-iid="${rc}"]`), onB = b.locator(`#bf .card[data-iid="${rc}"]`);
  await expect(onA).toBeVisible({ timeout:15000 }); await a.waitForTimeout(600);
  // Luke points at Rick's card (on Luke's screen Rick's mat is turned around): Rick sees Luke's pointer, with his name, on that card
  const [x, y] = await center(onA); await a.mouse.move(x - 5, y - 5); await a.mouse.move(x, y, { steps:4 });
  const ptr = b.locator(".peerptr:not(.gone)");
  await expect(ptr).toHaveCount(1, { timeout:5000 }); await expect(ptr.locator(".who")).toHaveText("Luke");
  // (the rune arrowhead, in Luke's seat color: the same color as the name beside it)
  const [fill, plate] = await ptr.evaluate(e => [e.querySelector("svg path").getAttribute("fill"), getComputedStyle(e.querySelector(".who")).backgroundColor]);
  expect(fill).toMatch(/^#[0-9a-f]{6}$/i); expect(plate).toBe(`rgb(${[1, 3, 5].map(i => parseInt(fill.slice(i, i + 2), 16)).join(", ")})`);
  expect(await ptr.evaluate(e => e.querySelector("svg path").getAttribute("d"))).toBe("M2 2L25 10.5L15.2 15.2L10.5 25Z");
  if (process.env.SHOT) await b.screenshot({ path:`${process.env.SHOT}-ptr.png`, clip:{ ...(await ptr.boundingBox()), x:(await ptr.boundingBox()).x - 30, y:(await ptr.boundingBox()).y - 30, width:180, height:110 } });
  await expect.poll(async () => inside(onB, (await ptr.boundingBox()) ? [(await ptr.boundingBox()).x, (await ptr.boundingBox()).y] : [0, 0])).toBe(true);
  // Off the mats (the middle of the table), his pointer isn't shown
  const [mx, my] = await center(a.locator("#side .lifebox")); await a.mouse.move(mx, my, { steps:3 });
  await expect(ptr).toHaveCount(0, { timeout:5000 });
  // Luke drags his card across his mat: Rick sees the card itself travel with Luke's pointer, and it's gone once it lands
  const card = a.locator(`#bf .card[data-iid="${lc}"]`), [cx, cy] = await center(card), fr = await a.locator("#myFrame").boundingBox();
  await a.mouse.move(cx, cy); await a.mouse.down(); await a.mouse.move(cx - 40, cy + 30, { steps:5 }); await a.mouse.move(fr.x + fr.width * 0.3, fr.y + fr.height * 0.6, { steps:8 });
  const pcard = b.locator(".peerptr:not(.gone) .pcard:not(.hidden)");
  await expect(pcard).toHaveCount(1, { timeout:5000 });
  await expect(pcard).toHaveAttribute("style", /background-image: url/);  // (the card's face: it's on the battlefield)
  if (process.env.SHOT) { await b.waitForTimeout(300); await b.screenshot({ path:`${process.env.SHOT}-drag.png` }); }
  await a.mouse.up();
  await expect(pcard).toHaveCount(0, { timeout:5000 });
  // Luke drags his card onto Rick's mat: once he says so, Rick takes control of it, about where Luke dropped it
  const ofr = await a.locator(".opp .oframe").boundingBox(), [gx, gy] = await center(card);
  await a.mouse.move(gx, gy); await a.mouse.down(); await a.mouse.move(gx, gy - 60, { steps:4 });
  await a.mouse.move(ofr.x + ofr.width * 0.5, ofr.y + ofr.height * 0.4, { steps:10 }); await a.mouse.up();
  await expect(a.locator(".modal-card h2")).toHaveText("Give Gamma Card to Rick?");
  await a.locator(".modal").getByRole("button", { name:"Give it to Rick", exact:true }).click();
  await expect(b.locator(`#bf .card[data-iid="${lc}"]`)).toBeVisible({ timeout:15000 });
  await expect(b.locator("#log")).toContainText("Luke gave control of Gamma Card to Rick.");
  await expect(a.locator(`#bf .card[data-iid="${lc}"]`)).toHaveCount(0);
  // (where he dropped it: the middle of the mat across and toward the near side, on Rick's own mat the other way up)
  const spot = await ktp(b, iid => { const c = ktPlay.me.zones.bf.find(c => c.iid === iid); return [c.x / 2, c.y]; }, lc);  // (two players: a mat is two quarters wide)
  expect(spot[0]).toBeGreaterThan(0.3); expect(spot[0]).toBeLessThan(0.65); expect(spot[1]).toBeGreaterThan(0.35);
  // Rick taps his card: Luke hears it; Rick draws: Luke sees a card fly off Rick's library, and hears it
  const cues = () => ktp(a, () => ktPlay.cues.slice());
  await b.locator(`#bf .card[data-iid="${rc}"]`).click();
  await expect.poll(async () => (await cues()).includes("tap"), { timeout:10000 }).toBe(true);
  await a.evaluate(() => { window.__fly = 0; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains("hitfly")) window.__fly++; }).observe(document.body, { childList:true }); });
  await b.locator("#libPile").dblclick();
  await expect.poll(() => a.evaluate(() => window.__fly), { timeout:10000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await cues()).includes("draw"), { timeout:10000 }).toBe(true);
  expect([...a.errors, ...b.errors]).toEqual([]);
  await browser.close();
});
