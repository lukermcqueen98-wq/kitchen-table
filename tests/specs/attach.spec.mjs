import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle, dragTo, tool, BASE } from "../support/players.mjs";

// Equipment and Auras attach by dragging them onto a card and tuck behind it with every name showing; arrows are a thin
// line with a light running to the target, magenta for attacks
test("attaching by drag, tucked names, and the arrows", async () => {
  const br = await launchBrowser(), ps = []; let room = "";
  for (const n of ["Luke", "Rick"]) {
    const p = await newPlayer(br, { oneByOne:true }); ps.push(p); await p.setViewportSize({ width:1440, height:860 });
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", n); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "15 Alpha Card\n15 Beta Card\n30 Gamma Card"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible();
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  const shot = async (p, n) => { if (process.env.KT_SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path:`${process.env.KT_SHOTS}/att-${n}.png` }); } };
  await expect(ps[0].locator(".opp")).toHaveCount(1, { timeout:20000 });
  await ps[0].click("#hubStart"); await ps[0].locator(".modal").getByRole("button", { name:"Start the game" }).click();
  for (const p of ps) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  const seat = await ps[0].evaluate(() => ktPlay.table.turnSeat), a = ps[seat - 1], b = ps[2 - seat];
  // (Alpha is an Equipment here, Beta an Aura; Gamma is a creature)
  for (const p of ps) await p.evaluate(() => {
    for (const c of ktPlay.cards.values()) if (c.name === "Alpha Card") c.type_line = "Artifact — Equipment"; else if (c.name === "Beta Card") { c.type_line = "Enchantment — Aura"; c.oracle_text = "Enchant creature"; }
    const z = ktPlay.me.zones, all = [...z.hand, ...z.lib], put = (name, n, x, y) => { for (let i = 0; i < n; i++) { const c = all.splice(all.findIndex(c => ktPlay.cards.get(c.id).name === name), 1)[0]; ktPlay.move(c.iid, "bf"); c.x = x + i * .17; c.y = y; delete c.etb; } };
    put("Gamma Card", 3, .1, .45); put("Alpha Card", 2, .75, .45); z.hand.push(z.lib.splice(z.lib.findIndex(c => ktPlay.cards.get(c.id).name === "Beta Card"), 1)[0]);
    ktPlay.changed();
  });
  const ids = p => p.evaluate(() => { const by = n => ktPlay.me.zones.bf.filter(c => ktPlay.cards.get(c.id).name === n).map(c => c.iid); return { g:by("Gamma Card"), e:by("Alpha Card"), aura:ktPlay.me.zones.hand.find(c => ktPlay.cards.get(c.id).name === "Beta Card").iid }; });
  const A = await ids(a), B = await ids(b), mine = i => a.locator(`#bf .card[data-iid="${i}"]`), theirs = i => a.locator(`.obf .card[data-iid="${i}"]`), att = i => a.evaluate(i => ktPlay.me.zones.bf.find(c => c.iid === i)?.att || "", i);
  await expect(theirs(B.g[0])).toBeVisible();

  // Held over a creature, an Equipment lights it up and says what letting go does
  await a.waitForTimeout(900);  // (the cards have settled)
  const from = await mine(A.e[0]).boundingBox(), to = await mine(A.g[0]).boundingBox();
  await a.mouse.move(from.x + 30, from.y + 40); await a.mouse.down(); await a.mouse.move(to.x + 40, to.y + 50, { steps:8 });
  await expect(mine(A.g[0])).toHaveClass(/attachto/); await expect(a.locator("#attachTag")).toHaveText("Attach Alpha Card"); await shot(a, "held");
  await a.mouse.up(); await expect(a.locator("#attachTag")).toHaveCount(0); expect(await att(A.e[0])).toBe(A.g[0]);
  // A second one, dropped on the first one's name or the creature, and an Aura straight from hand, go on the same creature
  await dragTo(a, mine(A.e[1]), mine(A.g[0])); await expect.poll(() => att(A.e[1])).toBe(A.g[0]);
  const inHand = a.locator(`#hand .card[data-iid="${A.aura}"]`), h0 = await inHand.boundingBox(); await a.mouse.move(h0.x + 50, h0.y + 12); await a.waitForTimeout(600);  // (your hand rises as you point at it)
  const h1 = await inHand.boundingBox(), g0 = await mine(A.g[0]).boundingBox(); await a.mouse.move(h1.x + 50, h1.y + 30); await a.mouse.down(); await a.mouse.move(g0.x + g0.width / 2, g0.y + g0.height / 2, { steps:10 }); await a.mouse.up(); await expect.poll(() => att(A.aura)).toBe(A.g[0]);
  // Tucked: straight above the creature, every name clear of the others and of the creature, on both screens
  for (const [p, box] of [[a, "#bf"], [b, ".obf"]]) {
    await expect(p.locator(`${box} .card.attached`)).toHaveCount(3);
    await p.waitForFunction(() => !document.getAnimations().some(x => x.playState === "running" && x.effect.getTiming().iterations !== Infinity && x.effect.target?.classList?.contains("card")));
    const names = await p.evaluate(([box, host]) => { const r = e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.bottom]; }; return { host:r(document.querySelector(`${box} .card[data-iid="${host}"]`)), l:[...document.querySelectorAll(`${box} .card.attached .attname`)].map(r).sort((x, y) => x[1] - y[1]) }; }, [box, A.g[0]]);
    names.l.forEach((n, i) => { expect(Math.abs(n[0] - names.host[0])).toBeLessThan(2); expect(n[2]).toBeLessThanOrEqual((names.l[i + 1]?.[1] ?? names.host[1]) + 1); });
  }
  await shot(a, "tucked"); await shot(b, "tucked-theirs");
  // A creature dropped on a creature doesn't attach, and dragging an attachment off frees it
  await dragTo(a, mine(A.g[1]), mine(A.g[2])); expect(await att(A.g[1])).toBe("");
  // On another player's creature: attached, not given away
  await a.evaluate(i => { ktPlay.me.zones.bf.find(c => c.iid === i).att = null; Object.assign(ktPlay.me.zones.bf.find(c => c.iid === i), { x:.9, y:.45 }); ktPlay.changed(); }, A.e[1]);
  await dragTo(a, mine(A.e[1]), theirs(B.g[2])); await expect.poll(() => att(A.e[1])).toBe(B.g[2]);
  await expect(a.locator("#modal")).toBeHidden(); await expect(a.locator("#arrows > path.link")).toHaveCount(1);

  // Arrows: the attack is magenta with a light on it, on both screens; the block is in the blocker's color
  await a.click("#attackBtn"); await dragTo(a, mine(A.g[0]), a.locator("#atkBar .atkdrop")); await a.locator("#atkBar").getByRole("button", { name:/^Send the attack/ }).click();
  for (const p of ps) { await expect(p.locator('#arrows > path[stroke="#ff5fa2"]')).toHaveCount(1); await expect(p.locator("#arrows > .comet")).toHaveCount(1); }
  await b.evaluate(([x, y]) => { ktPlay.me.zones.bf.find(c => c.iid === x).blk = y; ktPlay.changed(); }, [B.g[0], A.g[0]]);
  for (const p of ps) await expect(p.locator("#arrows > path.blockline")).toHaveCount(1);
  // Picking a target: the arrow follows the pointer, then stays on what was clicked
  await mine(A.g[2]).click({ button:"right" }); await a.getByRole("button", { name:"Target with an arrow..." }).click();
  const t = await theirs(B.g[1]).boundingBox(); await a.mouse.move(t.x + 20, t.y + 90, { steps:4 }); await expect(a.locator("#aim path")).toHaveCount(1); await a.mouse.click(t.x + 20, t.y + 90);
  await expect(a.locator("#aim")).toHaveCount(0); await expect(a.locator("#arrows > .comet")).toHaveCount(3); await shot(a, "arrows"); await shot(b, "arrows-theirs");
  // Animations off: plain arrows with heads, nothing moving
  await tool(a, "#motionBtn"); await a.evaluate(() => ktPlay.changed());
  await expect(a.locator("#arrows > .comet")).toHaveCount(0); await expect(a.locator("#arrows > path[marker-end]")).toHaveCount(3);
  for (const p of ps) expect(p.errors).toEqual([]);
  await br.close();
});
