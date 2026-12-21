import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, sitDown, settle, tile, tool, BASE } from "../support/players.mjs";

const NAMES = ["Luke", "Rick", "Sam", "Ana", "Bo", "Cy"];

test("Commander on the webcam table: six players see each other in two rows of three, and a seventh is turned away", async () => {
  test.setTimeout(240000);
  const browser = await launchBrowser();
  const ps = []; for (let i = 0; i < 7; i++) ps.push(await newPlayer(browser));
  const room = await sitDown(ps[0], NAMES[0], { mode:"cmdr" }); await settle(ps[0]);
  for (let i = 1; i < 6; i++) await sitDown(ps[i], NAMES[i], { room });
  for (const p of ps.slice(0, 6)) await expect(p.locator("#grid .tile")).toHaveCount(6, { timeout:30000 });
  await expect(ps[0].locator("#grid")).toHaveClass(/\bn6\b/);
  await expect(tile(ps[0], 6).locator(".pname")).toHaveText("Cy", { timeout:15000 });
  // Three across: the first and fourth cameras line up on the left, one above the other
  const [t1, t4] = [await tile(ps[0], 1).boundingBox(), await tile(ps[0], 4).boundingBox()];
  expect(Math.abs(t1.x - t4.x)).toBeLessThan(2); expect(t4.y).toBeGreaterThan(t1.y + t1.height - 2);

  await ps[6].goto(`${BASE}/index.html?room=${room}`); await ps[6].fill("#nameIn", "Dee"); await ps[6].click("#joinBtn");
  await expect(ps[6].locator("#lobbyErr")).toHaveText("This table already has 6 players.", { timeout:20000 });
  for (const p of ps) expect(p.errors).toEqual([]);
  await browser.close();
});

test("Commander on the digital table: four players at most, each sees the other three around the table; a fifth is offered a seat watching", async () => {
  test.setTimeout(240000);
  const browser = await launchBrowser();
  const ps = []; for (let i = 0; i < 5; i++) ps.push(await newPlayer(browser));
  let room = "";
  for (let i = 0; i < 4; i++) {
    const p = ps[i];
    await p.goto(`${BASE}/play.html?kt-test${room ? "&room=" + room : ""}`);
    await p.fill("#nameIn", NAMES[i]); await p.selectOption("#fmtSel", "cmdr");
    await p.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest");
    await p.click("#joinBtn");
    await expect(p.locator(".modal-card h2")).toHaveText("Who is your commander?", { timeout:15000 });
    await p.locator(".modal").getByRole("button", { name:"Done", exact:true }).click();
    if (!room) { room = new URL(p.url()).searchParams.get("room"); await settle(p); }
  }
  for (const p of ps.slice(0, 4)) await expect(p.locator(".opp")).toHaveCount(3, { timeout:30000 });
  await expect(ps[0].locator("#fmtSel option[value=cmdr]")).toHaveText("Commander (up to 4 players, 40 life)");
  await expect(ps[0].locator("#cmdGrid .cg-name")).toHaveCount(0);  // (commander damage: nothing in the middle until someone takes some)
  await expect(ps[0].locator("#cmdGrid .cg-add")).toBeVisible();
  // Long table: you on the near side, the others at your left end, across, and your right end, turned to face their seats
  const slots = await ps[0].evaluate(() => [...document.querySelectorAll(".opp")].map(o => o.dataset.slot));
  expect(slots).toEqual(["L", "T", "R"]);
  const sizes = await ps[0].evaluate(() => [...document.querySelectorAll(".oframe .obf, #myFrame #bf")].map(f => `${f.offsetWidth}x${f.offsetHeight}`));
  expect(sizes).toHaveLength(4); expect(new Set(sizes).size).toBe(1);
  await expect(ps[0].locator("#layoutBtn")).toHaveCount(0);  // (the long table is the only layout)
  for (const id of ["#libPile", "#lifeOut", "#logBtn", "#nextTurn"]) await expect(ps[0].locator(id)).toBeVisible();
  await expect(ps[0].locator("details.tmenu > summary")).toHaveText(["Table", "Game"]);

  // A fifth person sits down: the table is full, so they're offered to watch instead, and don't take a seat
  const fifth = ps[4];
  await fifth.goto(`${BASE}/play.html?kt-test&room=${room}`);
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

