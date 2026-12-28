/* Starts what the tests need: a web server for the page and fixtures, a local PeerJS signaling server (players find
   each other here instead of PeerJS's public server). */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { makeFixtures, OUT } from "./fixtures.mjs";

export const PORT = 8765, PEER_PORT = 9000, BASE = `http://127.0.0.1:${PORT}`;
const ROOT = path.resolve(import.meta.dirname, "..", "..");
const TYPES = { ".html":"text/html", ".js":"application/javascript", ".mjs":"application/javascript", ".json":"application/json",
  ".png":"image/png", ".jpg":"image/jpeg", ".gif":"image/gif", ".webm":"video/webm", ".mp4":"video/mp4", ".bin":"application/octet-stream", ".md":"text/markdown" };

export default async function globalSetup(){
  makeFixtures(BASE);
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, BASE).pathname);
    // /fixtures comes from the generated fixtures; everything else from the repo (the page itself)
    const file = url.startsWith("/fixtures/") ? path.join(OUT, url.slice(10))
      : path.join(ROOT, url === "/" ? "index.html" : url);
    if (!file.startsWith(OUT) && !file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type":TYPES[path.extname(file)] || "application/octet-stream", "Access-Control-Allow-Origin":"*" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(PORT, "127.0.0.1", r));
  const { PeerServer } = createRequire(import.meta.url)("peer");
  const peer = PeerServer({ port:PEER_PORT, path:"/", host:"127.0.0.1" });
  return async () => { server.close(); peer.close?.(); };
}
