import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle, dragTo } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

const DECK = `20 Gamma Card
20 Beta Card
20 Alpha Card`;
const ktp = (page, fn, arg) => page.evaluate(fn, arg);
const fetchTo = (page, name, zone) => ktp(page, ([name, zone]) => { const c = ktPlay.me.zones.lib.find(c => ktPlay.cards.get(c.id)?.name === name); ktPlay.move(c.iid, zone); delete c.etb; return c.iid; }, [name, zone]);
// (the test cards have no planeswalker: a copy of Beta Card that is one, with 4 loyalty)
const addWalker = page => ktp(page, () => { const k = [...ktPlay.cards.values()].find(x => x.name === "Beta Card"); ktPlay.cards.set("pw-test", { ...k, id:"pw-test", name:"Test Walker", type_line:"Legendary Planeswalker — Test", loyalty:"4" }); });

test("attacking: each planeswalker or battle is its own target, apart from its player", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser, { oneByOne:true }), b = await newPlayer(browser, { oneByOne:true });
  for (const p of [a, b]) await p.addInitScript(() => {});
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty"); await a.fill("#deckIn", DECK); await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  const room = new URL(a.url()).searchParams.get("room"); await settle(a);
  await b.goto(`${BASE}/play.html?kt-test&room=${room}`);
  await b.fill("#nameIn", "Rick"); await b.selectOption("#fmtSel", "sixty"); await b.fill("#deckIn", DECK); await b.click("#joinBtn");
  await expect(a.locator(".opp", { hasText:"Rick" })).toBeVisible({ timeout:15000 });
  await a.click("#startBtn"); await a.locator(".modal").getByRole("button", { name:"Start the game" }).click();
  for (const p of [a, b]) await p.locator(".modal").getByRole("button", { name:"Keep", exact:true }).click();
  await ktp(a, () => ktPlay.changeTable({ turnSeat:ktPlay.mySeat }));
  for (const p of [a, b]) await addWalker(p);
  // Rick has a planeswalker out (4 loyalty); Luke has two creatures
  const pw = await fetchTo(b, "Beta Card", "bf");
  await ktp(b, iid => { const c = ktPlay.me.zones.bf.find(c => c.iid === iid); c.id = "pw-test"; c.ctr = { loyalty:4 }; ktPlay.changed(); }, pw);
  const x = await fetchTo(a, "Gamma Card", "bf"), y = await fetchTo(a, "Gamma Card", "bf");
  await expect(a.locator(`.opp .obf .card[data-iid="${pw}"]`)).toHaveCount(1, { timeout:15000 });
  // Go to combat: Rick's box has his planeswalker as a target of its own
  await a.mouse.move(5, 5); await a.click("#attackBtn");
  const target = a.locator("#atkBar .atkpw", { hasText:"Test Walker (4)" });
  await expect(target).toBeVisible();
  // One creature at the planeswalker (dragged onto its target), one at Rick
  await dragTo(a, a.locator(`#bf .card[data-iid="${x}"]`), target);
  await expect(target).toContainText("Gamma Card");
  await dragTo(a, a.locator(`#bf .card[data-iid="${y}"]`), a.locator("#atkBar .atkdrop", { hasText:"Attack Rick" }).locator("> b"));
  await expect(a.locator("#atkBar .atkdrop", { hasText:"Attack Rick" }).locator("> .chips")).toContainText("Gamma Card");
  await a.locator("#atkBar").getByRole("button", { name:"Send the attack (2)", exact:true }).click();
  const atk = iid => ktp(a, iid => { const c = ktPlay.me.zones.bf.find(c => c.iid === iid); return [c.atk, c.aw]; }, iid);
  const rick = await ktp(a, () => +Object.entries(ktPlay.players).find(([, p]) => p.name === "Rick")[0]);
  expect(await atk(x)).toEqual([rick, pw]); expect(await atk(y)).toEqual([rick, ""]);
  await expect(b.locator("#log")).toContainText("Luke attacked Rick's Test Walker with Gamma Card.", { timeout:15000 });
  await expect(b.locator("#log")).toContainText("Luke attacked Rick with Gamma Card.");
  // "Send everything here" on the planeswalker sends both at it
  await a.click("#attackBtn");
  await a.locator("#atkBar .atkpw", { hasText:"Test Walker" }).getByRole("button", { name:"Send everything here" }).click();
  await a.locator("#atkBar").getByRole("button", { name:"Send the attack (2)", exact:true }).click();
  expect(await atk(x)).toEqual([rick, pw]); expect(await atk(y)).toEqual([rick, pw]);
  await browser.close();
});
