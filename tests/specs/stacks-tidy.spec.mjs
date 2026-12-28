import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle, dragTo, BASE } from "../support/players.mjs";

// Identical cards are one card marked ×8 with how many are tapped, on every screen; you choose how many tap or attack,
// and one that changes leaves the stack. Tidy sorts the board into creatures, other permanents and lands.
test("four players: copies stack, some of them attack, a changed one stands apart, and Tidy sorts the board", async () => {
  test.setTimeout(170000);
  const br = await launchBrowser(), ps = [], shot = async (p, n) => { if (process.env.KT_SHOTS) await p.screenshot({ path:`${process.env.KT_SHOTS}/st-${n}.png` }); }; let room = "";
  for (const n of ["Luke", "Rick", "Sam", "Ana"]) {
    const p = await newPlayer(br, { stacks:true }); ps.push(p); await p.setViewportSize({ width:1440, height:860 });
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", n); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "25 Gamma Card\n10 Sol Ring\n25 Forest"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible({ timeout:15000 });
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  for (const p of ps) await expect(p.locator(".opp")).toHaveCount(3, { timeout:30000 });
  await ps[0].click("#hubStart"); await ps[0].locator(".modal").getByRole("button", { name:"Start the game", exact:true }).click();
  for (const p of ps) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  await ps[0].waitForTimeout(1500);
  const turn = await ps[0].evaluate(() => ktPlay.table.turnSeat), a = ps[turn - 1], b = ps[turn % 4], foe = turn % 4 + 1;
  const ids = await a.evaluate(() => { const z = ktPlay.me.zones, take = (n, k) => { const l = [...z.hand, ...z.lib].filter(c => ktPlay.cards.get(c.id)?.name === n).slice(0, k).map(c => c.iid); l.forEach(i => ktPlay.move(i, "bf")); return l; };
    const lands = take("Forest", 5), rings = take("Sol Ring", 2), g = take("Gamma Card", 9); return { lands, rings, g }; });
  const mine = a.locator("#bf"), theirs = b.locator(`.opp[data-seat="${turn}"] .obf`), stack = mine.locator(`.copystack[data-mem~="${ids.g[0]}"]`), tag = stack.locator(".copies"), at = i => a.evaluate(i => { const c = ktPlay.me.zones.bf.find(c => c.iid === i); return [c.x, c.y]; }, i);
  // Nine creatures, two artifacts and five lands: three cards' room, on every screen
  for (const box of [mine, theirs]) { await expect(box.locator(".card")).toHaveCount(3); await expect(box.locator(`.copystack[data-mem~="${ids.g[0]}"] .copies`)).toHaveText("×9"); }
  // A click taps one; the menu taps as many as you say
  await stack.click(); await expect(tag).toHaveText("×91 tapped");
  await stack.click({ button:"right" }); await a.getByRole("menuitem", { name:"Tap 2", exact:true }).click();
  await expect(tag).toHaveText("×93 tapped"); await expect(theirs.locator(`.copystack[data-mem~="${ids.g[0]}"] .copies`)).toHaveText("×93 tapped"); await expect(stack).not.toHaveClass(/(^| )tapped/);
  // One with a counter leaves the stack, to a spot of its own beside it; the stack stays where it was
  const spot = await at(ids.g[0]);
  await a.evaluate(i => { ktPlay.me.zones.bf.find(c => c.iid === i).ctr = { "+1/+1":1 }; ktPlay.changed(); }, ids.g[8]);
  await expect(tag).toHaveText("×83 tapped"); await expect(mine.locator(`.card[data-iid="${ids.g[8]}"] .ctrs`)).toHaveText("+1/+1");
  expect(await at(ids.g[0])).toEqual(spot); await a.waitForTimeout(500);
  const apart = async (p, box) => { const l = await p.locator(`${box} .card`).evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; })), out = []; l.forEach((x, i) => l.slice(i + 1).forEach(y => { if (x[0] < y[1] - 2 && y[0] < x[1] - 2 && x[2] < y[3] - 2 && y[2] < x[3] - 2) out.push([x, y]); })); return out; };
  await shot(a, "split"); await expect.poll(() => apart(a, "#bf"), { timeout:8000 }).toEqual([]);
  // An artifact attached to one of them: that one stands apart, wearing it; taken off, both go back
  const wear = (r, i) => a.evaluate(([r, i]) => { ktPlay.me.zones.bf.find(c => c.iid === r).att = i; ktPlay.changed(); }, [r, i]);
  await wear(ids.rings[1], ids.g[0]); await expect(mine.locator(`.card.hashost[data-iid="${ids.g[0]}"]`)).toHaveCount(1); await expect(mine.locator(`.copystack[data-mem~="${ids.g[1]}"] .copies b`)).toHaveText("×7");
  await wear(ids.rings[1], null); await expect(tag).toHaveText("×83 tapped"); await expect(mine.locator(`[data-mem~="${ids.rings[1]}"] .copies`)).toHaveText("×2"); await expect.poll(() => apart(a, "#bf"), { timeout:8000 }).toEqual([]);
  expect(await at(ids.g[0])).toEqual(spot);
  // Combat: the stack dropped on a player asks how many; those three stand together beside the stack, with one arrow
  await a.click("#attackBtn"); await expect(a.locator("#atkBar .atkdrop")).toHaveCount(3);
  const mat = await a.locator(`.opp[data-seat="${foe}"] .oframe`).boundingBox(), hub = await a.locator("#side").boundingBox(), to = { x:mat.x + mat.width / 2 < 720 ? mat.x + 150 : mat.x + mat.width - 150, y:mat.y + mat.height / 2 };
  const s = await stack.boundingBox(); await a.mouse.move(s.x + s.width / 2, s.y + s.height / 2); await a.mouse.down(); await a.mouse.move(to.x, to.y, { steps:10 }); await a.mouse.up();
  await shot(a, "howmany"); await a.getByRole("menuitem", { name:"Attack with 3", exact:true }).click();
  await expect(a.locator("#atkBar .chips button")).toHaveText(["Gamma Card (3) ×"]); await expect(a.locator("#atkBar .sum")).toContainText("3 creatures attacking");
  await a.getByRole("button", { name:"Send the attack (3)" }).click();
  const atk = box => box.locator(".copystack.attacking");
  for (const box of [mine, theirs]) await expect(atk(box).locator(".copies")).toHaveText("×3");
  await expect(tag).toHaveText("×53 tapped"); expect(await at(ids.g[0])).toEqual(spot);
  await a.waitForTimeout(900); await expect(a.locator("#arrows > path")).toHaveCount(1); await expect.poll(() => apart(a, "#bf"), { timeout:8000 }).toEqual([]); await shot(a, "attack");
  // Two blocks on the stack of attackers: each blocker takes a different one
  await b.evaluate(() => { const z = ktPlay.me.zones; [...z.hand, ...z.lib].filter(c => ktPlay.cards.get(c.id)?.name === "Gamma Card").slice(0, 2).forEach(c => ktPlay.move(c.iid, "bf")); });
  await expect(b.locator("#bf .copystack .copies")).toHaveText("×2"); const hide = b.locator("#defendBox").getByRole("button", { name:/^Hide/ }); if (await hide.isVisible()) await hide.click();
  for (let i = 0; i < 2; i++) { await b.waitForTimeout(500); await atk(theirs).click({ button:"right", position:{ x:30, y:80 } }); await b.getByRole("menuitem", { name:"Gamma Card", exact:true }).nth(i ? 0 : 1).click(); }
  const blk = await b.evaluate(() => ktPlay.me.zones.bf.map(c => c.blk)); expect(new Set(blk).size).toBe(2); expect(blk.every(Boolean)).toBe(true); await shot(b, "blocks");
  // Combat over: they go back into the stack, where it was
  await a.click("#clearArrowsBtn").catch(() => a.evaluate(() => document.querySelector("#clearArrowsBtn").click()));
  await expect(tag).toHaveText("×83 tapped"); expect(await at(ids.g[0])).toEqual(spot);
  // Tidy, from a mess: creatures in front, the artifacts, then lands; nothing on top of anything, or under the piles or the middle box
  await a.evaluate(({ g }) => { const bf = ktPlay.me.zones.bf, ph = ktPlay.me.zones.lib.filter(c => ktPlay.cards.get(c.id)?.name === "Gamma Card").slice(0, 6).map(c => c.iid); ph.forEach(i => ktPlay.move(i, "bf"));
    ph.forEach((i, k) => { bf.find(c => c.iid === i).ctr = { Charge:k + 1 }; }); ktPlay.changed(); bf.forEach((c, i) => { c.x = .1 + (i * 37 % 50) / 100; c.y = (i * 53 % 60) / 100; }); ktPlay.changed(); }, ids);
  await a.waitForTimeout(500); await shot(a, "mess"); await a.click("#tidyBtn"); await a.waitForTimeout(700); await shot(a, "tidy");
  const top = async i => (await at(i))[1] * 1000;  // (where the cards are put, not where they are while still gliding)
  const left = async i => (await at(i))[0];
  expect(await top(ids.g[0])).toBeLessThan(await top(ids.rings[0])); expect(Math.abs(await top(ids.rings[0]) - await top(ids.lands[0]))).toBeLessThan(2); expect(await left(ids.rings[0])).toBeLessThan(await left(ids.lands[0]));  // (two rows of creatures: the rest share one)
  await expect.poll(() => apart(a, "#bf"), { timeout:8000 }).toEqual([]);
  const under = () => a.evaluate(() => [...document.querySelectorAll("#bf .card")].filter(e => { const r = e.getBoundingClientRect(); return ["#side", "#libPile", "#gyPile", "#exPile"].some(q => { const p = document.querySelector(q).getBoundingClientRect(); return p.width && r.left < p.right - 1 && r.right > p.left + 1 && r.top < p.bottom - 1 && r.bottom > p.top + 1; }); }).length); await expect.poll(under).toBe(0);
  await b.waitForTimeout(600); await expect.poll(() => apart(b, `.opp[data-seat="${turn}"] .obf`), { timeout:8000 }).toEqual([]); await shot(b, "tidy-theirs");
  // With fewer creatures, each kind has its own row; Undo puts them back
  await a.evaluate(() => { const bf = ktPlay.me.zones.bf; for (const c of bf) if (c.ctr?.Charge > 2) delete c.ctr; ktPlay.changed(); }); const was = await at(ids.lands[0]);
  await a.click("#tidyBtn"); await a.waitForTimeout(700); await shot(a, "tidy3"); expect(await top(ids.g[0])).toBeLessThan(await top(ids.rings[0])); expect(await top(ids.rings[0])).toBeLessThan(await top(ids.lands[0])); await expect.poll(() => apart(a, "#bf"), { timeout:8000 }).toEqual([]);
  await a.keyboard.press("Control+z"); await expect.poll(() => at(ids.lands[0])).toEqual(was);
  // Stacking off: each copy by itself again
  await mine.locator(`[data-mem~="${ids.rings[0]}"]`).click({ button:"right" }); await a.getByRole("menuitem", { name:/^Show copies one by one/ }).click();
  await expect(mine.locator(".copystack")).toHaveCount(0); await expect(mine.locator(".card")).toHaveCount(9 + 2 + 6 + 1); await expect(theirs.locator(".copystack")).toHaveCount(0);
  for (const p of ps) expect(p.errors).toEqual([]);
  await br.close();
});
