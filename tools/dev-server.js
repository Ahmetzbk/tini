// Local server: runs the real Worker in Node with a static ASSETS binding.
//   node tools/dev-server.js [port]        mock Deezer/MusicBrainz (tests)
//   LIVE=1 node tools/dev-server.js [port] real Deezer/MusicBrainz

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mockDeezer, mockMusicBrainz } from "./mock-music.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = +process.argv[2] || 8792;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};

globalThis.caches = {
  default: { match: async () => undefined, put: async () => {} },
};
const realFetch = globalThis.fetch;
if (!process.env.LIVE)
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname === "api.deezer.com") return mockDeezer(url);
    if (url.hostname === "musicbrainz.org") return mockMusicBrainz(url);
    return realFetch(input, init);
  };

const { default: worker } = await import("../worker/index.js");

const env = {
  ASSETS: {
    async fetch(req) {
      const u = new URL(req.url);
      let f = path.join(root, "public", decodeURIComponent(u.pathname));
      if (!f.startsWith(path.join(root, "public"))) f = "";
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory())
        f = path.join(root, "public", "index.html");
      return new Response(fs.readFileSync(f), {
        headers: {
          "content-type": MIME[path.extname(f)] || "application/octet-stream",
        },
      });
    },
  },
};
const ctx = { waitUntil() {} };

http
  .createServer(async (req, res) => {
    const r = await worker.fetch(
      new Request(`http://localhost:${port}${req.url}`, { method: req.method }),
      env,
      ctx,
    );
    const headers = {};
    r.headers.forEach((v, k) => (headers[k] = v));
    res.writeHead(r.status, headers);
    res.end(Buffer.from(await r.arrayBuffer()));
  })
  .listen(port, () =>
    console.log(
      `http://localhost:${port} (${process.env.LIVE ? "live" : "mock"} music data)`,
    ),
  );
