#!/usr/bin/env node
/* Builds combos.json for the deck page's Commander bracket: every two-card combo Commander Spellbook
   (commanderspellbook.com) knows of that's legal in Commander, where the two cards alone win the game, make
   something infinite, or wipe out everyone's lands. (Combos that also need a third card, or "any sacrifice outlet"
   and the like, aren't two-card combos.)

   node tools/build-combos.mjs <out.json>

   The file: { built, source, names:[card names], combos:[[a, b, kind]] } with a and b places in names and kind
   "w" (wins or goes infinite) or "m" (mass land denial). */
import fs from "node:fs";

const out = process.argv[2];
if (!out) { console.error("Usage: node tools/build-combos.mjs <out.json>"); process.exit(2); }
const UA = { "User-Agent":"KitchenTable/1.0 (combo list builder)", Accept:"application/json" };
async function getJson(url, tries = 4){
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, { headers:UA }); if (!r.ok) throw new Error(`${r.status} ${url}`); return await r.json(); }
    catch (e) { if (i >= tries) throw e; await new Promise(r => setTimeout(r, 2000 * i)); }
  }
}
// What makes a two-card combo count: it wins, makes something infinite (or close to it), or takes everyone's lands
const WINS = /^(win the game|each opponent loses the game|target opponent loses the game|infinite|near-infinite)/i, MLD = /^mass land denial$/i;
const names = [], at = new Map(), combos = new Map();
const idx = n => { if (!at.has(n)) { at.set(n, names.length); names.push(n); } return at.get(n); };
let url = "https://backend.commanderspellbook.com/variants/?" + new URLSearchParams({ q:"cards=2 legal:commander", limit:"100", ordering:"-popularity" }), pages = 0, seen = 0;
while (url) {
  const d = await getJson(url); pages++;
  for (const v of d.results || []) {
    seen++;
    if (v.status !== "OK" || (v.requires || []).length || (v.uses || []).length !== 2 || v.uses.some(u => (u.quantity || 1) !== 1)) continue;
    const [a, b] = v.uses.map(u => u.card.name); if (a === b) continue;
    const fs_ = (v.produces || []).map(p => p.feature?.name || "");
    const kind = fs_.some(f => MLD.test(f)) ? "m" : fs_.some(f => WINS.test(f)) ? "w" : ""; if (!kind) continue;
    const key = [a, b].sort().join("|"), was = combos.get(key);
    if (!was || (was[2] === "m" && kind === "w")) combos.set(key, [idx(a), idx(b), kind]);
  }
  url = d.next || "";
  if (pages > 400) throw new Error("Too many pages: stopping");
}
if (combos.size < 500) throw new Error(`Only ${combos.size} combos found: something's wrong, not writing ${out}`);
fs.writeFileSync(out, JSON.stringify({ built:new Date().toISOString().slice(0, 10), source:"Commander Spellbook (commanderspellbook.com)", names, combos:[...combos.values()] }));
console.log(`${combos.size} two-card combos (${[...combos.values()].filter(c => c[2] === "m").length} of them mass land denial), from ${seen} variants on ${pages} pages, ${names.length} cards: ${out}`);
