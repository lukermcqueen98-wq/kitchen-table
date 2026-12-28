import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle, dragTo } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const MYR = "0000aaaa-0000-4000-8000-00000000000a";
const SHOTS = process.env.KT_SHOTS;  // (a folder: keeps pictures of the board as the test goes)
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path:`${SHOTS}/${name}.png` }); } };

async function table(browser, query = "kt-test&dock"){
  const a = await newPlayer(browser), b = await newPlayer(browser); let room = "";
  for (const [i, p] of [a, b].entries()) {
    await p.setViewportSize({ width:1600, height:900 });
    await p.goto(`${BASE}/play.html?${query}${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", ["Luke", "Rick"][i]); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "30 Alpha Card\n30 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  // (whoever goes first, make it Luke's turn)
  await ktp(a, () => ktPlay.changeTable({ turnSeat:ktPlay.mySeat })); await a.waitForTimeout(400);
  return [a, b];
}
// Myr tokens (1/1 artifact creatures), straight onto the battlefield as another turn's
const myrs = (page, n) => ktp(page, ([id, n]) => {
  ktPlay.cards.set(id, { object:"card", id, name:"Myr", type_line:"Token Artifact Creature — Myr", oracle_text:"", power:"1", toughness:"1", image_uris:{ small:"https://cards.scryfall.io/small/1.png", normal:"https://cards.scryfall.io/normal/1.png" } });
  const out = []; for (let i = 0; i < n; i++) { const c = { iid:`myr${Math.random().toString(36).slice(2, 9)}`, id, x:0.05 + (i % 8) * 0.1, y:0.05, tapped:false, fd:false, face:0, ctr:{}, tok:true, etb:-1 }; ktPlay.me.zones.bf.push(c); out.push(c.iid); }
  ktPlay.changed(); return out;
}, [MYR, n]);
const pile = p => p.locator("#bf .card.copies");
const theirs = p => p.locator(".opp .obf .card.copies");
const pick = async (page, n, label) => { await page.locator("#menu input").fill(String(n)); await page.getByRole("menuitem", { name:label }).click(); };

test("identical cards stack with a count: pick how many to tap, and one that changes stands on its own", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(), [a, b] = await table(browser);
  const ids = await myrs(a, 8);
  await expect(pile(a)).toHaveCount(1); await expect(a.locator("#bf .card")).toHaveCount(1);
  await expect(pile(a).locator(".stackn")).toHaveText("×8"); await expect(theirs(b).locator(".stackn")).toHaveText("×8");
  // A click asks how many; tapped ones stay in the stack, which says how many are tapped
  await pile(a).click(); await expect(a.locator("#menu .mh")).toHaveText("Myr ×8 (8 untapped, 0 tapped)");
  await a.getByRole("button", { name:"One more" }).click(); await expect(a.getByRole("menuitem", { name:"Tap 2", exact:true })).toBeVisible();
  await shot(a, "picker");
  await pick(a, 3, "Tap 3");
  await expect(pile(a)).toHaveCount(1); await expect(pile(a).locator(".stackup")).toHaveText("3 tapped"); await expect(pile(a)).not.toHaveClass(/tapped/);
  await expect(theirs(b).locator(".stackup")).toHaveText("3 tapped"); await expect(b.locator("#log")).toContainText("Luke tapped 3 Myrs.");
  await shot(a, "stack");
  // All tapped: the stack lies sideways; untap some
  await pile(a).click(); await a.getByRole("button", { name:"All 8" }).click(); await a.getByRole("menuitem", { name:"Tap 5", exact:true }).click();
  await expect(pile(a)).toHaveClass(/tapped/); await expect(pile(a).locator(".stackup")).toHaveText("8 tapped");
  await pile(a).click({ button:"right" }); await pick(a, 6, "Untap 6");
  await expect(pile(a).locator(".stackup")).toHaveText("2 tapped");
  // Undo puts them back
  await a.keyboard.press("Control+z"); await expect(pile(a).locator(".stackup")).toHaveText("8 tapped"); await a.keyboard.press("u");
  // A counter on one: it leaves the stack, to a spot of its own; two with the same counter stack together
  await ktp(a, id => { ktPlay.me.zones.bf.find(c => c.iid === id).ctr = { "+1/+1":1 }; ktPlay.changed(); }, ids[4]);
  await expect(pile(a).locator(".stackn")).toHaveText("×7"); await expect(a.locator("#bf .card")).toHaveCount(2);
  const [p, one] = [await pile(a).boundingBox(), await a.locator(`#bf .card[data-iid="${ids[4]}"]`).boundingBox()];
  expect(Math.abs(p.x - one.x) >= p.width || Math.abs(p.y - one.y) >= p.height * 0.9).toBe(true);
  await ktp(a, id => { ktPlay.me.zones.bf.find(c => c.iid === id).ctr = { "+1/+1":1 }; ktPlay.changed(); }, ids[5]);
  await expect(pile(a)).toHaveCount(2); await expect(theirs(b)).toHaveCount(2);
  // The counters gone: one stack again
  await ktp(a, () => { for (const c of ktPlay.me.zones.bf) c.ctr = {}; ktPlay.changed(); });
  await expect(pile(a)).toHaveCount(1); await expect(pile(a).locator(".stackn")).toHaveText("×8");
  // Several of them at once: the menu for picked cards acts on that many
  await pile(a).click(); await pick(a, 2, /^More for 2/); await expect(a.locator("#menu .mh")).toHaveText("2 cards picked");
  await a.getByRole("menuitem", { name:"Put them into your graveyard", exact:true }).click();
  await expect(pile(a).locator(".stackn")).toHaveText("×6");
  // Another player destroys one from the stack
  await expect(theirs(b).locator(".stackn")).toHaveText("×6");
  await theirs(b).click({ button:"right" }); await expect(b.locator("#menu .mh").first()).toHaveText("Luke's Myr (one of 6)");
  await b.getByRole("menuitem", { name:"Destroy it (to the graveyard)" }).click();
  await expect(pile(a).locator(".stackn")).toHaveText("×5");
  // Stacking off: one by one, none on top of another; and on again
  await pile(a).click(); await a.getByRole("menuitem", { name:/one by one/ }).click();
  await expect(pile(a)).toHaveCount(0); await expect(a.locator("#bf .card")).toHaveCount(5); await a.waitForTimeout(700);
  const xs = await a.locator("#bf .card").evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
  xs.forEach((p, i) => xs.slice(i + 1).forEach(q => expect(Math.abs(p[0] - q[0]) >= p[2] * 0.95 || Math.abs(p[1] - q[1]) >= p[3] * 0.85).toBe(true)));
  expect([...a.errors, ...b.errors]).toEqual([]);
  await browser.close();
});

test("a stack attacks with as many as you pick, and a blocked one steps out of it", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(), [a, b] = await table(browser);
  await myrs(a, 8); await myrs(b, 3);
  await expect(theirs(b)).toHaveCount(1);
  await pile(a).click(); await pick(a, 3, "Attack with 3...");
  await expect(pile(a).locator(".stackup")).toHaveText("3 to attack"); await expect(a.locator("#atkBar .chips button")).toHaveText("3 Myr ×");
  await shot(a, "plan");
  // (the chip keeps one home; dragging the stack onto their mat asks how many more)
  await a.locator("#atkBar .chips button").click(); await expect(pile(a).locator(".stackup")).toHaveText("2 to attack");
  const from = await pile(a).boundingBox(), mat = await a.locator('.opp[data-seat] .oframe').boundingBox();
  await a.mouse.move(from.x + 20, from.y + 20); await a.mouse.down(); await a.mouse.move(mat.x + 60, mat.y + mat.height / 2, { steps:8 }); await a.mouse.up();
  await expect(a.locator("#menu .mh")).toHaveText("Myr: attack Rick"); await pick(a, 1, "Attack with 1");
  await expect(pile(a).locator(".stackup")).toHaveText("3 to attack");
  await a.getByRole("button", { name:"Send the attack (3)" }).click();
  // The attackers are a stack of their own, apart from the five at home
  await expect(pile(a)).toHaveCount(2); await expect(a.locator("#bf .card.copies.attacking .stackn")).toHaveText("×3"); await expect(a.locator("#bf .card.copies:not(.attacking) .stackn")).toHaveText("×5");
  await expect(theirs(b)).toHaveCount(2); await expect(b.locator("#arrows > path[stroke='#ff5fa2']")).toHaveCount(1);  // (one arrow for the whole stack)
  await a.locator("#bf .card.copies.attacking").click(); await pick(a, 3, "Tap 3");
  await shot(a, "attack"); await shot(b, "attacked");
  // Rick blocks one with one of his stack (listed once): both step out
  await b.getByRole("button", { name:"Got it" }).click();
  await b.locator(".opp .card.copies.attacking").click({ button:"right" });
  await expect(b.getByRole("menuitem", { name:"Myr", exact:true })).toHaveCount(1); await b.getByRole("menuitem", { name:"Myr", exact:true }).click();
  await expect(a.locator("#bf .card.copies.attacking .stackn")).toHaveText("×2"); await expect(a.locator("#bf .card.attacking:not(.copies)")).toHaveCount(1);
  await expect(b.locator("#bf .card.blocking")).toHaveCount(1); await expect(pile(b).locator(".stackn")).toHaveText("×2");
  await a.waitForTimeout(800); await shot(a, "blocked"); await shot(b, "blocking");
  const boxes = await a.locator("#bf .card").evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  boxes.forEach((p, i) => boxes.slice(i + 1).forEach(q => expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(30)));
  // The turn passes: one stack again on both sides
  await a.click("#nextTurn");
  await expect(pile(a)).toHaveCount(1); await expect(pile(a).locator(".stackn")).toHaveText("×8"); await expect(pile(b).locator(".stackn")).toHaveText("×3");
  expect([...a.errors, ...b.errors]).toEqual([]);
  await browser.close();
});

test("Tidy sorts your board into rows: creatures along your edge, then lands, then other permanents", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(), [a, b] = await table(browser);
  await myrs(a, 6);
  // A messy board: artifacts, lands, a Myr with a counter, and an artifact attached to it, all over the place
  const [host, att] = await ktp(a, () => {
    const from = n => ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === n), z = ktPlay.me.zones;
    const art = []; for (let i = 0; i < 4; i++) { const c = from("Alpha Card"); ktPlay.move(c.iid, "bf"); c.ctr = { charge:i + 1 }; art.push(c); }
    for (let i = 0; i < 5; i++) ktPlay.move(from("Forest").iid, "bf");
    z.bf[0].ctr = { "+1/+1":2 }; art[3].att = z.bf[0].iid;
    z.bf.forEach((c, i) => { c.x = (i * 0.37) % 0.8; c.y = (i * 0.23) % 0.6; }); ktPlay.changed(); return [z.bf[0].iid, art[3].iid];
  });
  await a.waitForTimeout(600); await shot(a, "messy");
  await a.locator("#tidyBtn").evaluate(e => e.click());
  await a.waitForTimeout(900); await shot(a, "tidy"); await shot(b, "tidy-seen");
  const rows = await ktp(a, () => { const o = { creature:[], other:[], land:[] }; for (const e of document.querySelectorAll("#bf .card:not(.attached)")) { const c = ktPlay.me.zones.bf.find(c => c.iid === e.dataset.iid), t = ktPlay.cards.get(c.id).type_line, r = e.getBoundingClientRect(); o[/Creature/.test(t) ? "creature" : /Land/.test(t) ? "land" : "other"].push([r.x, r.y, r.width, r.height]); } return o; });
  expect(rows.creature.length).toBe(2); expect(rows.other.length).toBe(3); expect(rows.land.length).toBe(1);
  for (const r of Object.values(rows)) { expect(Math.max(...r.map(x => x[1])) - Math.min(...r.map(x => x[1]))).toBeLessThan(3); r.sort((p, q) => p[0] - q[0]).forEach((p, i) => { if (i) expect(p[0]).toBeGreaterThanOrEqual(r[i - 1][0] + r[i - 1][2]); }); }
  expect(rows.creature[0][1]).toBeGreaterThan(rows.land[0][1]); expect(rows.land[0][1]).toBeGreaterThan(rows.other[0][1]);
  await expect(a.locator(`#bf .card.attached[data-iid="${att}"]`)).toHaveCount(1); await expect(a.locator("#bf .attname.top")).toHaveCount(1);
  expect(await ktp(a, ([h, t]) => ktPlay.me.zones.bf.find(c => c.iid === t).att === h, [host, att])).toBe(true);
  // One undo puts everything back, and S does the same as the button
  const at = () => ktp(a, () => JSON.stringify(ktPlay.me.zones.bf.map(c => [c.x, c.y])));
  const tidy = await at(); await a.keyboard.press("Control+z"); expect(await at()).not.toBe(tidy);
  await a.keyboard.press("s"); expect(await at()).toBe(tidy);
  // A crowded board stays on the mat, clear of the piles
  await ktp(a, () => { const z = ktPlay.me.zones; for (let i = 0; i < 26; i++) { const c = z.lib.find(c => ktPlay.cards.get(c.id)?.name === "Alpha Card"); if (!c) break; ktPlay.move(c.iid, "bf"); c.ctr = { charge:i + 9 }; } ktPlay.changed(); });
  await a.keyboard.press("s"); await a.waitForTimeout(900); await shot(a, "crowded");
  const out = await a.evaluate(() => { const f = document.querySelector("#bf").getBoundingClientRect(), piles = ["#side", "#libPile", "#gyPile", "#exPile"].map(q => document.querySelector(q).getBoundingClientRect());
    return [...document.querySelectorAll("#bf .card:not(.attached)")].map(e => e.getBoundingClientRect()).filter(r => r.x < f.x - 2 || r.right > f.right + 2 || r.y < f.y - 2 || r.bottom > f.bottom + 2 || piles.some(p => r.x < p.right - 2 && r.right > p.x + 2 && r.y < p.bottom - 2 && r.bottom > p.y + 2)).length; });
  expect(out).toBe(0);
  expect([...a.errors, ...b.errors]).toEqual([]);
  await browser.close();
});

test("an Equipment dropped on a stack goes on one of them, and only that one steps out", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser(), [a, b] = await table(browser);
  const ids = await myrs(a, 5);
  const eq = await ktp(a, () => {
    for (const c of ktPlay.cards.values()) if (c.name === "Alpha Card") c.type_line = "Artifact — Equipment";
    const c = ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === "Alpha Card"); ktPlay.move(c.iid, "bf"); c.x = 1.1; c.y = 0.5; ktPlay.changed(); return c.iid;
  });
  await expect(pile(a).locator(".stackn")).toHaveText("×5"); await a.waitForTimeout(900);
  await dragTo(a, a.locator(`#bf .card[data-iid="${eq}"]`), pile(a));
  await expect(pile(a).locator(".stackn")).toHaveText("×4"); await expect(theirs(b).locator(".stackn")).toHaveText("×4");
  const host = await ktp(a, i => ktPlay.me.zones.bf.find(c => c.iid === i).att, eq); expect(ids).toContain(host);
  await a.waitForTimeout(600); await shot(a, "equipped");
  const [p, q] = await a.evaluate(h => [document.querySelector("#bf .copies"), document.querySelector(`#bf .card[data-iid="${h}"]`)].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), host);
  expect(Math.abs(p[0] - q[0]) >= p[2] - 2 || Math.abs(p[1] - q[1]) >= p[3] - 2).toBe(true);
  // Off again: back to one stack
  await ktp(a, i => { ktPlay.me.zones.bf.find(c => c.iid === i).att = null; ktPlay.changed(); }, eq);
  await expect(pile(a).locator(".stackn")).toHaveText("×5");
  expect([...a.errors, ...b.errors]).toEqual([]);
  await browser.close();
});
