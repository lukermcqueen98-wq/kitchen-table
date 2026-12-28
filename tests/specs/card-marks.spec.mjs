import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle, BASE } from "../support/players.mjs";

// Counters and buffs read as what they add up to, down a card's right edge; key terms are icons down its left; none of
// them covers the name, the power/toughness or each other, and pointing at the card spells them out
test("counters, buffs and key terms on a card, and in words beside its picture", async () => {
  const br = await launchBrowser(), ps = []; let room = "";
  for (const n of ["Luke", "Rick"]) {
    const p = await newPlayer(br); ps.push(p); await p.setViewportSize({ width:1440, height:860 });
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", n); await p.selectOption("#fmtSel", "sixty"); await p.fill("#deckIn", "60 Gamma Card"); await p.click("#joinBtn");
    await expect(p.locator("#table")).toBeVisible();
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  const [a, b] = ps; await expect(a.locator(".opp")).toHaveCount(1, { timeout:20000 });
  await a.click("#hubStart"); await a.locator(".modal").getByRole("button", { name:"Start the game" }).click();
  for (const p of ps) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  const ids = await a.evaluate(() => {
    const z = ktPlay.me.zones, ids = z.hand.slice(0, 7).map(c => c.iid); ids.forEach(i => ktPlay.move(i, "bf"));
    const set = [{ ctr:{ "+1/+1":3 } }, { ctr:{ "+1/+1":5, Shield:1 }, eot:[2, 2], kw:[{ n:"Flying" }, { n:"Trample" }, { n:"Haste", eot:true }] }, { ctr:{ "-1/-1":2, Stun:1 }, kw:[{ n:"Lifelink" }] },
      { ctr:{ Loyalty:4 }, kw:[{ n:"Prowess" }, { n:"Ward 2" }] }, { ctr:{ "+1/+1":12, Quest:2, Oil:3 }, mod:[1, 1], eot:[-1, 0], kw:["Flying", "Vigilance", "Menace", "Reach", "Deathtouch"].map(n => ({ n })) }, { ctr:{ "+1/+0":2, Flying:1 }, tapped:true }, { ctr:{ "+1/+1":1 }, mod:[1, 1] }];
    set.forEach((x, i) => Object.assign(z.bf.find(c => c.iid === ids[i]), x, { x:.06 + (i % 4) * .115 + (i > 3 ? .02 * (i - 4) : 0), y:i < 4 ? .2 : .56 })); ktPlay.changed(); return ids;
  });
  const want = [["+3/+3"], ["+5/+5", "1", "+2/+2"], ["-2/-2", "1"], ["4"], ["+12/+12", "2 Que", "\u2022\u2022\u2022"], ["+2/+0", "1"], ["+1/+1", "+1/+1"]];
  for (const [p, box] of [[a, "#bf"], [b, ".obf"]]) {
    await expect(p.locator(`${box} .cmarks`)).toHaveCount(7);
    for (const [i, w] of want.entries()) await expect(p.locator(`${box} .card[data-iid="${ids[i]}"] .cmarks span`)).toHaveText(w);
    await expect(p.locator(`${box} .card[data-iid="${ids[1]}"] .kwtags svg`)).toHaveCount(3); await expect(p.locator(`${box} .card[data-iid="${ids[4]}"] .kwtags > span`)).toHaveCount(4);
    await p.waitForTimeout(700);
    if (process.env.KT_SHOTS) await p.screenshot({ path:`${process.env.KT_SHOTS}/mk-${box === "#bf" ? "mine" : "theirs"}.png` });
    // Nothing on top of anything else, on the cards standing upright, whichever font the player's computer has
    for (const font of ["", "Sora", "Arial, 'Liberation Sans'", "Verdana, 'DejaVu Sans'"]) {
    await p.evaluate(f => document.documentElement.style.setProperty("--sans", f || null), font);
    const hits = await p.evaluate(([box, ids]) => ids.flatMap(i => { const c = document.querySelector(`${box} .card[data-iid="${i}"]`), l = [...c.querySelectorAll(".cmarks span, .kwtags > span, .pt")].map(e => [e.textContent, e.getBoundingClientRect()]), out = [];
      for (let x = 0; x < l.length; x++) { if (l[x][1].top < c.getBoundingClientRect().top + c.offsetHeight * .11) out.push("name: " + l[x][0]); for (let y = x + 1; y < l.length; y++) { const [p, q] = [l[x][1], l[y][1]]; if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push(`${l[x][0]} / ${l[y][0]}`); } }
      return out; }), [box, ids.filter((_, i) => i !== 5)]);
    expect(hits, font).toEqual([]);
    }
    await p.evaluate(() => document.documentElement.style.removeProperty("--sans"));
    await p.locator(`${box} .card[data-iid="${ids[1]}"]`).hover({ position:{ x:30, y:70 } });
    const now = p.locator("#popTerms .now"); await expect(now).toContainText("Now 10/11 (printed 3/4)");
    for (const t of ["5 +1/+1 counters", "Shield1 counter", "+2/+2until end of turn", "Hasteuntil end of turn"]) await expect(now).toContainText(t);
    if (process.env.KT_SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path:`${process.env.KT_SHOTS}/mk-${box === "#bf" ? "mine" : "theirs"}-pop.png` }); }
  }
  for (const p of ps) expect(p.errors).toEqual([]);
  await br.close();
});
