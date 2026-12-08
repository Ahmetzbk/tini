// Calls to our Worker with a small on-device cache and a concurrency limit.

const KEY = "tini-veri-v1";
const DAY = 86400000;
const TTL = {
  sanatci: 30,
  benzer: 10,
  kart: 3,
  etiket: 30,
  bul: 30,
  ara: 1,
  arama: 1,
  sarki: 30,
  radyo: 1,
  albumx: 30,
};

let store = {};
try {
  store = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
} catch {
  store = {};
}
let dirty = false;
function save() {
  if (dirty) return;
  dirty = true;
  setTimeout(() => {
    dirty = false;
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      // Full: drop the oldest half and try once more.
      const keys = Object.keys(store).sort((a, b) => store[a][0] - store[b][0]);
      for (const k of keys.slice(0, keys.length >> 1)) delete store[k];
      try {
        localStorage.setItem(KEY, JSON.stringify(store));
      } catch {}
    }
  }, 400);
}
export function clearCache() {
  store = {};
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

let running = 0;
const waiting = [];
const LIMIT = 6;
async function slot(fn) {
  if (running >= LIMIT) await new Promise((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    const next = waiting.shift();
    if (next) next();
  }
}

const inflight = new Map();
async function get(kind, path, direct) {
  const key = kind + ":" + path;
  const hit = store[key];
  if (hit && Date.now() - hit[0] < TTL[kind] * DAY) return hit[1];
  if (inflight.has(key)) return inflight.get(key);
  const p = slot(async () => {
    for (let i = 0; i < 3; i++) {
      const r = await fetch(direct ? direct.url : "/api/" + path).catch(
        () => null,
      );
      if (r && r.ok) return direct ? direct.read(await r.json()) : r.json();
      if (r && r.status < 500) throw new Error("api " + r.status);
      await new Promise((res) => setTimeout(res, 900 * (i + 1)));
    }
    throw new Error("Müzik verisine şu an ulaşılamıyor.");
  })
    .then((d) => {
      store[key] = [Date.now(), d];
      save();
      return d;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

const enc = encodeURIComponent;
export const api = {
  sanatci: (ad) => get("sanatci", "sanatci?ad=" + enc(ad)),
  ara: (q) => get("ara", "ara?q=" + enc(q)),
  benzer: (id) => get("benzer", "benzer/" + id),
  kart: (id) => get("kart", "kart/" + id),
  bul: (a, t) => get("bul", `bul?a=${enc(a)}&t=${enc(t)}`),
  arama: (q) => get("arama", "arama?q=" + enc(q)),
  sarki: (id) => get("sarki", "sarki/" + id),
  radyo: (id) => get("radyo", "radyo/" + id),
  albumx: (id) => get("albumx", "albumx/" + id),
  // Cached tags only, no request (moods use what has arrived so far).
  etiketVar: (ad) => {
    const h = store["etiket:etiket?ad=" + enc(ad)];
    return h ? h[1].tags : null;
  },
};

// MusicBrainz turns away Cloudflare's shared addresses, so the visitor's browser asks it
// directly (it allows CORS); on localhost the Worker (mock or live) answers instead.
const tagNorm = (s) =>
  String(s || "")
    .toLocaleLowerCase("tr")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
function mbDirect(name) {
  if (/^(localhost|127\.)/.test(globalThis.location?.hostname || "localhost"))
    return null;
  const q = `artist:"${String(name).replace(/"/g, "").slice(0, 100)}"`;
  return {
    url:
      "https://musicbrainz.org/ws/2/artist/?fmt=json&limit=3&query=" + enc(q),
    read(d) {
      const a = (d.artists || []).find(
        (x) => tagNorm(x.name) === tagNorm(name),
      );
      const tags = a
        ? (a.tags || [])
            .filter((t) => t.count > 0)
            .sort((x, y) => y.count - x.count)
            .slice(0, 12)
            .map((t) => t.name.toLowerCase())
        : [];
      return { tags, country: (a && a.country) || "" };
    },
  };
}

// MusicBrainz wants about one request a second: one slow queue, newest wishes first.
const tagQueue = [];
let tagBusy = false;
// Each arrival fires a "tini-etiket" event on window.
export function etiketIste(names) {
  const onEach = () => globalThis.dispatchEvent?.(new Event("tini-etiket"));
  for (const n of names)
    if (api.etiketVar(n) === null && !tagQueue.includes(n)) tagQueue.push(n);
  if (tagBusy) return;
  tagBusy = true;
  (async () => {
    while (tagQueue.length) {
      const n = tagQueue.shift();
      try {
        await get("etiket", "etiket?ad=" + enc(n), mbDirect(n));
        onEach(n);
      } catch {}
      await new Promise((r) => setTimeout(r, 1100));
    }
    tagBusy = false;
  })();
}

export const onizleme = (id) => "/api/dinle/" + id;
