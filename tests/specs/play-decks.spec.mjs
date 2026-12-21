import { test, expect } from "@playwright/test";
import { launchBrowser, newPlayer, tool } from "../support/players.mjs";
import { BASE } from "../support/global-setup.mjs";

// A small stand-in for precons.json (the real one is built from MTGJSON and Scryfall when the site is published)
const names = ["Gamma Card", "Sol Ring", "Forest", "Alpha Card", "Beta Card"];
const PRECONS = { built:"2026-09-01", names, decks:[
  { name:"Gamma Growth", set:"TCM", date:"2026-08-01", type:"Commander Deck", fmt:"cmdr", std:false, beginner:false, colors:"UG", size:100, art:"",
    cmdr:[0], main:[1, 1, 2, 98], side:[], desc:"Simic (blue-green) Commander deck (2026), led by Gamma Card. Focus: ramp (extra mana)." },
  { name:"Alpha Starter", set:"TST", date:"2026-07-01", type:"Starter Kit", fmt:"sixty", std:true, beginner:true, colors:"", size:60, art:"",
    cmdr:[], main:[3, 20, 2, 40], side:[4, 2], desc:"Colorless Starter Kit (60-card, 2026). Legal in Standard." },
  { name:"Old Beta Theme", set:"OLD", date:"2004-01-01", type:"Theme Deck", fmt:"sixty", std:false, beginner:true, colors:"", size:60, art:"",
    cmdr:[], main:[4, 20, 2, 40], side:[], desc:"Colorless Theme Deck (60-card, 2004). Not legal in Standard any more (fine for casual games)." }] };

test("digital table: picking an official deck (Commander and 60-card), with descriptions and card lists", async () => {
  test.setTimeout(120000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser);
  await a.route("**/precons.json", r => r.fulfill({ status:200, contentType:"application/json", body:JSON.stringify(PRECONS) }));
  await a.goto(`${BASE}/play.html?kt-test`);
  // A new player starts on the official decks: Commander decks first, each with its description
  await expect(a.locator("#tabOfficial")).toHaveAttribute("aria-selected", "true");
  await expect(a.locator("#pcList .pc")).toHaveCount(1);
  await expect(a.locator("#pcList .pc").first()).toContainText("led by Gamma Card");
  // 60-card decks: Standard-legal ones, then all of them, then only good first decks, and searching
  await a.selectOption("#pcKind", "std");
  await expect(a.locator("#pcList .pc h4")).toHaveText(["Alpha Starter"]);
  await expect(a.locator("#pcCount")).toContainText("Standard as of 2026-09-01");
  await a.selectOption("#pcKind", "sixty");
  await expect(a.locator("#pcList .pc")).toHaveCount(2);
  await a.fill("#pcSearch", "alpha card");  // (a card in the deck)
  await expect(a.locator("#pcList .pc h4")).toHaveText(["Alpha Starter"]);
  await a.fill("#pcSearch", "theme deck");  // (its kind)
  await expect(a.locator("#pcList .pc h4")).toHaveText(["Old Beta Theme"]);
  await a.fill("#pcSearch", "");
  await expect(a.locator("#pcList .pc")).toHaveCount(2);
  await a.check("#pcFirst");
  // Its cards, then picking it: the list, name and format are filled in and checked against Standard
  await a.locator(".pc", { hasText:"Alpha Starter" }).getByRole("button", { name:"See the cards" }).click();
  await expect(a.locator(".modal .cardlist").first()).toContainText("20 Alpha Card");
  await a.locator(".modal").getByRole("button", { name:"Use this deck" }).click();
  await expect(a.locator("#fmtSel")).toHaveValue("sixty");
  await expect(a.locator("#legalSel")).toHaveValue("standard");
  await expect(a.locator("#deckName")).toHaveValue("Alpha Starter");
  await expect(a.locator("#deckInfo")).toContainText("60 cards found. Sideboard: 2.");
  await expect(a.locator(".pc.on h4")).toHaveText("Alpha Starter");
  // A Commander precon: its commander is picked when you sit down
  await a.selectOption("#pcKind", "cmdr");
  await a.locator(".pc", { hasText:"Gamma Growth" }).getByRole("button", { name:"Use this deck" }).click();
  await expect(a.locator("#fmtSel")).toHaveValue("cmdr");
  await expect(a.locator("#deckInfo")).toContainText("100 cards found. Commander: Gamma Card.");
  await expect(a.locator("#deckIn")).toHaveValue(/^Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest$/);
  await a.fill("#nameIn", "Luke"); await a.click("#joinBtn");
  await expect(a.locator(".modal-card h2")).toHaveText("Who is your commander?");
  await expect(a.locator(".modal .chips")).toContainText("Gamma Card");
  await a.locator(".modal").getByRole("button", { name:"Done", exact:true }).click();
  // Commander tax shows in the command zone (what the next cast costs extra), not on the battlefield
  await a.locator("#czone .card").click({ button:"right" });
  await a.getByRole("menuitem", { name:"Cast (to the battlefield)" }).click();
  await expect(a.locator("#bf .card")).toHaveCount(1);
  await expect(a.locator("#bf .card .tax")).toHaveCount(0);
  await a.locator("#bf .card").click({ button:"right" });
  await a.locator(".modal").getByRole("button", { name:"Command zone", exact:true }).click();
  await expect(a.locator("#czone .card .tax")).toHaveText("Tax +2");
  // Magic terms: the Terms window lists them (the same list as the webcam table's), searchable
  await tool(a, "#termsBtn");
  await expect(a.locator(".modal-card h2")).toHaveText("Magic terms");
  // (every term with its meaning showing, A to Z, filters by group, and no links to other sites)
  await expect(a.locator(".modal .ktt-item").first()).toBeVisible();
  expect(await a.locator(".modal .ktt-item").count()).toBeGreaterThan(400);
  await expect(a.locator(".modal a")).toHaveCount(0);
  // Search: the name first, then meanings that mention it; a different ending still finds it
  await a.fill(".modal .ktt-search", "trample");
  await expect(a.locator(".modal .ktt-item .ktt-name b").first()).toHaveText("Trample");
  await expect(a.locator(".modal .ktt-def").first()).toContainText("lethal");
  await a.fill(".modal .ktt-search", "can't be blocked");
  await expect(a.locator(".modal .ktt-item", { hasText:"Menace" })).toHaveCount(1);
  await a.fill(".modal .ktt-search", "scried");
  await expect(a.locator(".modal .ktt-item .ktt-name b").first()).toHaveText("Scry");
  // Groups: ability words only, then jump to a letter
  await a.fill(".modal .ktt-search", "");
  await a.locator(".modal .ktt-cats button", { hasText:"Ability words" }).click();
  await expect(a.locator(".modal .ktt-item .ktt-tag").first()).toHaveText("Ability words");
  await expect(a.locator(".modal .ktt-item", { hasText:"Landfall" })).toHaveCount(1);
  await expect(a.locator(".modal .ktt-item", { hasText:"Trample" })).toHaveCount(0);
  await a.locator(".modal .ktt-az button", { hasText:"T" }).click();
  await expect(a.locator('.modal .ktt-letter[data-letter="T"]')).toBeInViewport();
  expect(a.errors).toEqual([]);
  await browser.close();
});

test("digital table: an Archidekt export, with printings, categories, a sideboard and a maybeboard", async () => {
  const browser = await launchBrowser();
  const a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.selectOption("#fmtSel", "cmdr");
  await a.fill("#deckIn", [
    "1x Gamma Card (tst) 2 [Commander{top}]",
    "1x Sol Ring (cmm) 400 *F* [Ramp,Artifact]",
    "1x Rhystic Study (pcy) 4 [Draw] ^Have,#37d67a^",
    "1x Alpah Card (tst) 0 [Creature]",  // (a typo: found by its printing)
    "1x Beta Card (tst) 1 [Sideboard{noDeck}{noPrice}]",
    "1x Commander's Sphere (tst) 6 [Maybeboard{noDeck}{noPrice}]",
    "96x Forest (plst) SLD-63 [Land]"].join("\n"));
  await a.click("#loadDeck");
  await expect(a.locator("#deckInfo")).toContainText("100 cards found. Commander: Gamma Card.", { timeout:15000 });
  await expect(a.locator("#deckInfo")).toContainText("Sideboard: 1.");
  await expect(a.locator("#deckInfo")).not.toContainText("Not found");
  expect(a.errors).toEqual([]);
  await browser.close();
});

test("digital table: Scryfall saying 'too many requests' or not answering doesn't turn a deck into 'not found'", async () => {
  test.setTimeout(90000);
  const browser = await launchBrowser();
  const a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.selectOption("#fmtSel", "cmdr");
  const list = "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest";
  // Two "429 Too Many Requests" first: it waits and tries again
  let calls = 0;
  await a.route(/cards\/collection/, r => ++calls <= 2 ? r.fulfill({ status:429, headers:{ "Retry-After":"1" }, body:"" }) : r.fallback());
  await a.fill("#deckIn", list); await a.click("#loadDeck");
  await expect(a.locator("#deckInfo")).toContainText("100 cards found. Commander: Gamma Card.", { timeout:30000 });
  expect(calls).toBe(3);
  // No answer at all: says so (not "not found"), and Sit down waits for a real lookup
  await a.unroute(/cards\/collection/);
  await a.route(/cards\/collection/, r => r.fulfill({ status:503, body:"" }));
  await a.fill("#deckIn", list + "\n1 Alpha Card"); await a.click("#loadDeck");
  await expect(a.locator("#deckInfo")).toContainText("Scryfall (the card database) didn't answer", { timeout:40000 });
  await expect(a.locator("#deckInfo")).not.toContainText("Not found");
  await a.fill("#nameIn", "Luke"); await a.click("#joinBtn");
  await expect(a.locator("#lobbyErr")).toContainText("didn't answer", { timeout:40000 });
  // Scryfall back: Check deck works again
  await a.unroute(/cards\/collection/);
  await a.click("#loadDeck");
  await expect(a.locator("#deckInfo")).toContainText("101 cards found", { timeout:30000 });
  // One line Scryfall turns down (a request it rejects): the rest of the list is still found
  await a.route(/cards\/collection/, r => /Weird Card/.test(r.request().postData() || "") ? r.fulfill({ status:422, body:"" }) : r.fallback());
  await a.fill("#deckIn", list + "\n1 Weird Card"); await a.click("#loadDeck");
  await expect(a.locator("#deckInfo")).toContainText("100 cards found. Commander: Gamma Card.", { timeout:40000 });
  await expect(a.locator("#deckInfo")).toContainText("Not found (left out): Weird Card");
  expect(a.errors).toEqual([]);
  await browser.close();
});

test("digital table: a decklist's printings are the ones you get (by set and number, by set alone, and each line its own)", async () => {
  const browser = await launchBrowser();
  const a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.fill("#nameIn", "Luke"); await a.selectOption("#fmtSel", "sixty");
  await a.fill("#deckIn", [
    "4 Sol Ring (ALT) 3",        // (set and collector number)
    "4 Gamma Card (alt)",        // (the set alone)
    "4 Beta Card",               // (no printing: the usual one)
    "3 Rhystic Study (ALT) 4", "1 Rhystic Study (TST) 4",  // (two printings of one card, each line its own)
    "4 Alpha Card (ALT) 9",      // (a number that isn't that card: by name instead)
    "4 Commander's Sphere (ZZZ) 12",  // (a printing Scryfall doesn't have: by name instead, and it says so)
    "36 Forest"].join("\n"));
  await a.click("#loadDeck");
  await expect(a.locator("#deckInfo")).toContainText("60 cards found.", { timeout:15000 });
  await expect(a.locator("#deckInfo")).not.toContainText("Not found (left out)");
  await expect(a.locator("#deckInfo")).toContainText("Your printings: 4 lines matched by set.");
  await expect(a.locator("#deckInfo")).toContainText("Printing not found, so the usual one is used: Alpha Card (ALT 9), Commander's Sphere (ZZZ 12)");
  await a.click("#joinBtn");
  await expect(a.locator("#table")).toBeVisible({ timeout:15000 });
  const sets = await a.evaluate(() => { const out = {}; for (const id of ktPlay.deckIds) { const k = ktPlay.cards.get(id); (out[k.name] ||= {})[k.set || "?"] = (out[k.name][k.set || "?"] || 0) + 1; } return out; });
  expect(sets["Sol Ring"]).toEqual({ alt:4 });
  expect(sets["Gamma Card"]).toEqual({ alt:4 });
  expect(sets["Beta Card"]).toEqual({ tst:4 });
  expect(sets["Rhystic Study"]).toEqual({ alt:3, tst:1 });
  expect(sets["Alpha Card"]).toEqual({ tst:4 });
  expect(sets["Commander's Sphere"]).toEqual({ tst:4 });
  expect(a.errors).toEqual([]);
  await browser.close();
});

test("digital table: the deck page shows a Commander deck's bracket (December 2026 brackets), with why", async () => {
  const browser = await launchBrowser();
  const a = await newPlayer(browser);
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.selectOption("#fmtSel", "cmdr");
  const info = a.locator("#deckInfo .bracket");
  // No Game Changers (Sol Ring is fine in every bracket): Bracket 2, Battlecruiser
  await a.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n98 Forest"); await a.click("#loadDeck");
  await expect(info).toContainText("Bracket 2: Battlecruiser", { timeout:15000 });
  await expect(info).toContainText("no Game Changers, no two-card combos, no mass land denial");
  await expect(info).toContainText("Bracket 1 (Exhibition) if it's built around a theme");
  // One Game Changer (Rhystic Study): Bracket 3, Clash
  await a.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n1 Rhystic Study\n97 Forest"); await a.click("#loadDeck");
  await expect(info).toContainText("Bracket 3: Clash", { timeout:15000 });
  await expect(info).toContainText("1 Game Changer (Rhystic Study), none of them fast mana");
  // The rest of the rules, from card data: fast mana, more than 3 or 6 Game Changers, a two-card combo, two extra-turn cards, mass land denial
  const r = await a.evaluate(() => {
    let k = 0; const mk = (name, text = "", gc = false) => { const id = `bk-${++k}`; ktPlay.cards.set(id, { id, name, oracle_text:text, game_changer:gc, type_line:"Artifact" }); return id; };
    const gcs = n => Array.from({ length:n }, (_, i) => mk(`GC ${i}`, "", true)), b = ids => { const x = ktPlay.deckBracket(ids); return `${x.b} ${x.why}`; };
    return {
      three:b(gcs(3)), four:b(gcs(4)), seven:b(gcs(7)), fast:b([mk("Mana Vault"), ...gcs(1)]), fourFast:b(["Mana Vault", "Chrome Mox", "Mox Opal", "Ancient Tomb"].map(n => mk(n))),
      combo:b([mk("Thassa's Oracle"), mk("Demonic Consultation")]), turns:b([mk("Time Warp", "Target player takes an extra turn after this one."), mk("Temporal Manipulation", "Target player takes an extra turn after this one.")]),
      oneTurn:b([mk("Time Warp", "Target player takes an extra turn after this one.")]), mld:b([mk("Armageddon", "Destroy all lands.")]),
    };
  });
  expect(r.three).toMatch(/^3 3 Game Changers/); expect(r.four).toMatch(/^4 4 Game Changers, more than 3/); expect(r.seven).toMatch(/^5 7 Game Changers, more than 6/);
  expect(r.fast).toMatch(/^4 fast mana \(Mana Vault\)/); expect(r.fourFast).toMatch(/^5 .*4 fast-mana Game Changers, more than 3/);
  expect(r.combo).toMatch(/^4 .*two-card combo \(Thassa's Oracle \+ Demonic Consultation\)/); expect(r.turns).toMatch(/^4 2 extra-turn cards/);
  expect(r.oneTurn).toMatch(/^2 .*only one extra-turn card/); expect(r.mld).toMatch(/^5 mass land denial \(Armageddon\)/);
  // A 60-card deck has no bracket
  await a.selectOption("#fmtSel", "sixty");
  await a.fill("#deckIn", "30 Gamma Card\n30 Forest"); await a.click("#loadDeck");
  await expect(a.locator("#deckInfo")).toContainText("60 cards found.", { timeout:15000 });
  await expect(info).toHaveCount(0);
  expect(a.errors).toEqual([]);
  await browser.close();
});

test("digital table: the bracket uses every two-card combo in the combo list (combos.json), and a combo that takes the lands", async () => {
  const browser = await launchBrowser();
  const a = await newPlayer(browser);
  // (a combo list in the published format: Beta Card + Alpha Card win; Commander's Sphere + Sol Ring take everyone's lands)
  await a.route(/\/combos\.json$/, r => r.fulfill({ status:200, contentType:"application/json",
    body:JSON.stringify({ built:"2026-12-21", source:"test", names:["Beta Card", "Alpha Card", "Commander's Sphere", "Sol Ring"], combos:[[0, 1, "w"], [2, 3, "m"]] }) }));
  await a.goto(`${BASE}/play.html?kt-test`);
  await a.selectOption("#fmtSel", "cmdr");
  const info = a.locator("#deckInfo .bracket");
  await a.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Alpha Card\n1 Beta Card\n97 Forest"); await a.click("#loadDeck");
  await expect(info).toContainText("Bracket 4: High-Power", { timeout:15000 });
  await expect(info).toContainText("a two-card combo (Alpha Card + Beta Card)");
  await a.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Sol Ring\n1 Commander's Sphere\n97 Forest"); await a.click("#loadDeck");
  await expect(info).toContainText("Bracket 5: Unlimited", { timeout:15000 });
  await expect(info).toContainText("a combo that takes everyone's lands (Commander's Sphere + Sol Ring)");
  // (only both cards together count)
  await a.fill("#deckIn", "Commander\n1 Gamma Card\n\nDeck\n1 Alpha Card\n1 Sol Ring\n97 Forest"); await a.click("#loadDeck");
  await expect(info).toContainText("Bracket 2: Battlecruiser", { timeout:15000 });
  expect(a.errors).toEqual([]);
  await browser.close();
});
