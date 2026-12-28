/* Test players: each one is a Chromium browser with a fake camera and microphone, pointed at the local signaling
   server, with stand-ins for the CDN libraries, Scryfall, the AI models, and speech recognition. */
import { chromium, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
import { OUT, NAMES, cardId } from "./fixtures.mjs";
import { BASE, PEER_PORT } from "./global-setup.mjs";

const MODULES = path.resolve(import.meta.dirname, "..", "node_modules");
const LIBS = { "peerjs.min.js":"peerjs/dist/peerjs.min.js", "qrcode.min.js":"qrcodejs/qrcode.min.js", "opencv.js":"@techstark/opencv-js/dist/opencv.js" };
const card = k => ({ object:"card", id:cardId(k), name:NAMES[k], set:"tst", collector_number:String(k), type_line:k === 2 ? "Legendary Creature — Test" : k === 6 ? "Sorcery" : k === 4 ? "Instant" : "Artifact", oracle_text:k === 6 ? "Each opponent draws a card, then you draw a card for each opponent who drew a card this way." : k === 4 ? "Target player draws two cards." : "{T}: Add {C}{C}.", mana_cost:"{2}{G/U}", scryfall_uri:"https://scryfall.com",
  color_identity:k === 2 ? ["G", "U"] : k === 5 ? ["B"] : [], ...(k === 2 ? { power:"3", toughness:"4" } : {}),
  // (Commander's Sphere stands in for Cut a Deal, a sorcery that makes each opponent draw; Rhystic Study is an instant that says "Target player draws two cards.")
  // (for the deck check: Gwenom is banned in Commander, and Sol Ring is banned in Modern and restricted in Vintage)
  legalities:{ commander:k === 5 ? "banned" : "legal", duel:"legal", modern:k === 3 ? "banned" : "legal", vintage:k === 3 ? "restricted" : "legal" },
  image_uris:{ small:`https://cards.scryfall.io/small/${k % 3}.png`, normal:`https://cards.scryfall.io/normal/${k % 3}.png`, art_crop:`https://cards.scryfall.io/art_crop/${k % 3}.png` } });
const FOREST = { object:"card", id:"00000009-0000-4000-8000-000000000009", name:"Forest", type_line:"Basic Land — Forest", oracle_text:"({T}: Add {G}.)", mana_cost:"",
  produced_mana:["G"], image_uris:{ small:"https://cards.scryfall.io/small/0.png", normal:"https://cards.scryfall.io/normal/0.png" } };
const json = (route, body, status = 200) => route.fulfill({ status, contentType:"application/json", headers:{ "access-control-allow-origin":"*" }, body:JSON.stringify(body) });

// camera: "card" shows the Gamma Card on a playmat; otherwise Chromium's default test pattern. mic: "phrases" plays speech-length sounds.
export async function launchBrowser({ camera, mic } = {}){
  const args = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
  if (camera === "card") args.push(`--use-file-for-fake-video-capture=${path.join(OUT, "camera.y4m")}`);
  if (mic === "phrases") args.push(`--use-file-for-fake-audio-capture=${path.join(OUT, "phrases.wav")}`);
  return chromium.launch({ args });
}

// noWebcam: the computer has a microphone but no camera (like a player whose phone is their camera)
// rejectPhrases: the speech stand-in takes a phrase list (like newer Chrome) but fails with an unexpected error when given one
// choose: show the main screen ("Digital Magic or WEBCAM Magic?"); otherwise the webcam lobby opens directly
// mediaOff: start with the mic muted and the camera hidden at the table, as players do (otherwise both start on)
export async function newPlayer(browser, { lisp = false, rejectPhrases = false, noWebcam = false, choose = false, mediaOff = false, oneByOne = false } = {}){
  const ctx = await browser.newContext({ permissions:["camera", "microphone", "clipboard-read", "clipboard-write"], viewport:{ width:1400, height:900 } });
  await ctx.route(/fonts\.g/, r => r.fulfill({ status:200, body:"" }));
  await ctx.route(/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/, r => {
    const url = r.request().url();
    if (/transformers@/.test(url)) return r.fulfill({ path:path.join(import.meta.dirname, "fake-transformers.js"), contentType:"application/javascript" });
    const lib = Object.keys(LIBS).find(k => url.endsWith(k));
    return lib ? r.fulfill({ path:path.join(MODULES, LIBS[lib]), contentType:"application/javascript" }) : r.fulfill({ status:404, body:"" });
  });
  await ctx.route(/svgs\.scryfall\.io/, r => r.fulfill({ status:200, contentType:"image/svg+xml", body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="#ccc"/></svg>' }));
  await ctx.route(/cards\.scryfall\.io/, r => r.fulfill({ path:path.join(OUT, `art${/\/(\d)\.png/.exec(r.request().url())?.[1] || 0}.png`), contentType:"image/png", headers:{ "access-control-allow-origin":"*" } }));
  await ctx.route(/api\.scryfall\.com/, r => {
    const u = decodeURIComponent(r.request().url()).toLowerCase(), byId = /\/cards\/(0{7}\d)/.exec(u);
    const k = NAMES.findIndex(n => u.includes(n.toLowerCase()));
    if (/named\?(exact|fuzzy)=forest$/.test(u) || u.includes(FOREST.id)) return json(r, FOREST);
    // decklists: up to 75 names at a time
    if (u.includes("/cards/collection")) {
      const ids = JSON.parse(r.request().postData() || "{}").identifiers || [], data = [], not_found = [];
      for (const id of ids) {
        // (by printing: the stand-in set "tst", collector number = the card's place in NAMES)
        // (a second printing of each stand-in card: set "alt", same collector numbers, its own id; by number, or by name within the set)
        const alt = k => ({ ...card(k), id:`aaaaaaaa-0000-4000-8000-00000000000${k}`, set:"alt" });
        if (id.set === "alt") { const k = id.collector_number !== undefined ? (/^\d$/.test(id.collector_number) ? +id.collector_number : -1) : NAMES.findIndex(x => x.toLowerCase() === String(id.name || "").toLowerCase()); if (NAMES[k]) data.push(alt(k)); else not_found.push(id); continue; }
        if (id.collector_number !== undefined) { const k = id.set === "tst" && /^\d$/.test(id.collector_number) ? +id.collector_number : -1; if (NAMES[k]) data.push(card(k)); else not_found.push(id); continue; }
        const n = String(id.name || "").toLowerCase(), i = NAMES.findIndex(x => x.toLowerCase() === n); if (i >= 0) data.push(card(i)); else if (n === "forest") data.push(FOREST); else not_found.push(id); }
      return json(r, { object:"list", data, not_found });
    }
    if (u.includes("/catalog/keyword-abilities")) return json(r, { data:["Flying", "Offspring", "Fear"] });
    if (u.includes("/catalog/keyword-actions")) return json(r, { data:["Forage", "Cast"] });
    if (u.includes("/catalog/ability-words")) return json(r, { data:["Coven", "Eerie"] });
    if (u.includes("/catalog/")) return json(r, { data:NAMES });
    if (byId) return json(r, card(+byId[1].slice(-1)));
    if (k >= 0) return json(r, u.includes("/search") ? { data:[card(k)] } : card(k));
    return json(r, {}, 404);
  });
  await ctx.addInitScript(([peerPort, lisp, rejectPhrases]) => {
    // Point PeerJS at the local signaling server
    let P; Object.defineProperty(window, "Peer", { configurable:true, get(){ return P; },
      set(v){ P = class extends v { constructor(id, o = {}){ super(id, { ...o, host:"127.0.0.1", port:peerPort, path:"/", secure:false }); } }; } });
    // Speech recognition stand-in: whatever the test puts in window.__say is "heard" the next time captions start
    // and an error the test puts in window.__speechError is reported the next time it starts (like Brave's "network")
    class FakeSR { start(){
      if (rejectPhrases && this.phrases?.length) { setTimeout(() => { this.onerror?.({ error:"bad-grammar" }); this.onend?.(); }, 100); return; }
      const t = window.__say, err = window.__speechError;
      if (err) { window.__speechError = null; setTimeout(() => this.onerror?.({ error:err }), 200); }
      if (t) { window.__say = null; setTimeout(() => this.onresult?.({ resultIndex:0, results:[Object.assign([{ transcript:t }], { isFinal:true })] }), 400); }
    } stop(){} }
    if (rejectPhrases) { FakeSR.prototype.phrases = null; window.SpeechRecognitionPhrase = class { constructor(phrase, boost){ this.phrase = phrase; this.boost = boost; } }; }
    window.SpeechRecognition = FakeSR;
    // Every WebRTC connection the page opens, so a test can cut one (like a network hiccup)
    const RPC = window.RTCPeerConnection; window.__pcs = [];
    window.RTCPeerConnection = class extends RPC { constructor(...x){ super(...x); window.__pcs.push(this); } };
    if (lisp) try { localStorage.setItem("kt-lisp-me", "1"); } catch {}
  }, [PEER_PORT, lisp, rejectPhrases]);
  if (!choose) await ctx.addInitScript(() => { try { localStorage.setItem("kt-skip-chooser", "1"); } catch {} });
  if (!mediaOff) await ctx.addInitScript(() => { try { localStorage.setItem("kt-media-on", "1"); } catch {} });
  // (oneByOne: identical cards on the digital table aren't stacked, for tests that work with several copies of a card)
  if (oneByOne) await ctx.addInitScript(() => { try { localStorage.setItem("kt-dig-copies", "0"); } catch {} });
  if (noWebcam) await ctx.addInitScript(() => {
    const md = navigator.mediaDevices, gum = md.getUserMedia.bind(md), en = md.enumerateDevices.bind(md);
    md.getUserMedia = c => c?.video ? Promise.reject(new DOMException("No camera", "NotFoundError")) : gum(c);
    md.enumerateDevices = async () => (await en()).filter(d => d.kind !== "videoinput");
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", e => page.errors.push(e.message));
  page.on("dialog", d => d.accept());
  return page;
}

// The table code's first player needs a few seconds before the table is "theirs" to share with joiners
export const settle = (page, ms = 3500) => page.waitForTimeout(ms);

export { BASE, fs };
// A button in one of the digital table's top-bar menus (Turn, Table, Game): opens its menu first if needed
export async function tool(page, sel){
  const b = page.locator(sel);
  if (!await b.isVisible()) await page.locator(`details.tmenu:has(${sel}) > summary`).click();
  await b.click();
}

// Drags one element onto another with the mouse (the table's drag and drop uses pointer events)
export async function dragTo(page, from, to){
  // (the table redraws often: measure again if an element was just replaced)
  const box = async l => { for (let i = 0; i < 40; i++) { const r = await l.boundingBox().catch(() => null); if (r) return r; await page.waitForTimeout(50); } throw new Error("dragTo: element not visible"); };
  await from.evaluate(e => Promise.all(e.getAnimations().filter(x => x.effect.getTiming().iterations !== Infinity).map(x => x.finished.catch(() => {})))).catch(() => {});  // (a card still gliding into place; an attacker's glow never ends)
  // (press only once it's still and on top: a hand still sliding away, or a redraw's glide, would take the press instead)
  let a = await box(from);
  for (let i = 0, last = ""; i < 60; i++) {
    const top = await from.evaluate(e => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (e.contains(h) || h.contains(e)); }).catch(() => false);
    a = await box(from); const now = [a.x, a.y, a.width, a.height].map(Math.round).join();
    if (top && now === last) break; last = now; await page.waitForTimeout(50);
  }
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 + 20, { steps:3 });
  if (!await page.locator(".card.ghost").count()) throw new Error("dragTo: the press didn't pick the card up");
  // (where the target is now: the table can redraw mid-drag, and boxes placed by it, like the attack bar, can shift)
  const b2 = await box(to);
  await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2, { steps:6 });
  const b3 = await box(to); if (Math.abs(b3.x - b2.x) + Math.abs(b3.y - b2.y) > 1) await page.mouse.move(b3.x + b3.width / 2, b3.y + b3.height / 2, { steps:2 });
  await page.mouse.up();
}
