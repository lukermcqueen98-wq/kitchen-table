import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, settle, tool, BASE } from "../support/players.mjs";

const NAMES = ["Luke", "Rick", "Sam", "Ana", "Bo", "Cy"];

test("Commander on the digital table: four players at most, each sees the other three around the table; a fifth is offered a seat watching", async () => {
  test.setTimeout(240000);
  const browser = await launchBrowser();
  const ps = []; for (let i = 0; i < 5; i++) ps.push(await newPlayer(browser));
  let room = "";
  for (let i = 0; i < 4; i++) {
    const p = ps[i];
    await p.goto(`${BASE}/play.html?kt-test&dock${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", NAMES[i]); await p.selectOption("#fmtSel", "cmdr");
    await p.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest");
    await p.click("#joinBtn");
    await expect(p.locator(".modal-card h2")).toHaveText("Who is your commander?", { timeout:15000 });
    await p.locator(".modal").getByRole("button", { name:"Done", exact:true }).click();
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  for (const p of ps.slice(0, 4)) await expect(p.locator(".opp")).toHaveCount(3, { timeout:30000 });
  await expect(ps[0].locator("#fmtSel option[value=cmdr]")).toHaveText("Commander (up to 4 players, 40 life)");
  await expect(ps[0].locator("#zoom")).toBeHidden();  // (commander damage: the tracker, in place of the card viewer)
  await expect(ps[0].locator("#cmdTrack .ct-row")).toHaveCount(3);
  // A quarter each: you at the bottom left, the others clockwise in turn order
  const slots = await ps[0].evaluate(() => [...document.querySelectorAll(".opp")].map(o => o.dataset.slot));
  expect(slots).toEqual(["TL", "TR", "BR"]);
  const sizes = await ps[0].evaluate(() => [...document.querySelectorAll(".oframe .obf, #myFrame #bf")].map(f => `${f.offsetWidth}x${f.offsetHeight}`));
  expect(sizes).toHaveLength(4); expect(new Set(sizes).size).toBe(1);
  // (the mats touch and fill the window under the top bar, each outlined in its player's color)
  const gaps = await ps[0].evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), q = s => r(`.opp[data-slot="${s}"] .oframe`), me = r("#myFrame"), [a, b, c] = ["TL", "TR", "BR"].map(q);
    return [a.left, me.left, innerWidth - b.right, innerWidth - c.right, innerHeight - me.bottom, innerHeight - c.bottom, a.top - r("#table header").bottom, b.left - a.right, c.left - me.right, me.top - a.bottom, c.top - b.bottom].map(v => Math.round(Math.abs(v))); });
  expect(gaps.every(g => g <= 1), `gaps: ${gaps}`).toBe(true);
  const edges = await ps[0].evaluate(() => [...document.querySelectorAll(".oframe, #myFrame")].map(e => getComputedStyle(e, "::after").borderTopColor));
  expect(new Set(edges).size).toBe(4);
  await expect(ps[0].locator("#layoutBtn")).toHaveCount(0);  // (this is the only layout)
  for (const id of ["#libPile", "#lifeOut", "#logBtn", "#nextTurn"]) await expect(ps[0].locator(id)).toBeVisible();
  await expect(ps[0].locator("details.tmenu > summary")).toHaveText(["Table", "Game"]);

  // A fifth person sits down: the table is full, so they're offered to watch instead, and don't take a seat
  const fifth = ps[4];
  await fifth.goto(`${BASE}/play.html?kt-test&dock&room=${room}`);
  await fifth.fill("#nameIn", "Dee"); await fifth.selectOption("#fmtSel", "cmdr");
  await fifth.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest"); await fifth.click("#joinBtn");
  await expect(fifth.locator(".modal-card h2")).toHaveText("This table is full", { timeout:30000 });
  await expect(fifth.locator(".modal")).toContainText("It already has 4 players, the most for Commander.");
  await fifth.locator(".modal").getByRole("button", { name:"Watch instead", exact:true }).click();
  // ...and watching, they see all four players
  await expect(fifth.locator(".opp")).toHaveCount(4, { timeout:30000 });
  await expect(ps[0].locator("#watchers")).toHaveText("Watching: Dee", { timeout:15000 });
  for (const p of ps.slice(0, 4)) await expect(p.locator(".opp")).toHaveCount(3);  // (no fifth player at the table)

  // Starting the game shuffles the turn order once, for the four players
  await ps[0].click("#startBtn"); await ps[0].locator(".modal").getByRole("button", { name:"Start the game" }).click();
  await expect(ps[0].locator("#log")).toContainText("Turn order (chosen at random):");
  const order = await ps[0].evaluate(() => ktPlay.table.order);
  expect([...order].sort()).toEqual([1, 2, 3, 4]);
  for (const p of ps.slice(0, 4)) expect(p.errors).toEqual([]);
  await browser.close();
});

