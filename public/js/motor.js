// The recommendation engine.
// 1. Seeds: the listener's strongest artists (play time, recency, saved songs, few skips).
// 2. A neighbourhood: each seed's related artists, weighted by the seed and by rank.
// 3. New = never in the history. Likes add seeds, dislikes remove artists.
// 4. Lists (moods, genres, the week's discovery) mix new artists with the listener's own songs,
//    one or two songs per artist, in a fixed order per list until the listener asks for a new one.

import { norm } from "./parse.js";

export const SEED_N = 25;
// The week's songs come from this many top new artists (loaded before the home page shows).
export const WEEK_POOL = 40;

export const MOODS = {
  enerjik: {
    ad: "Enerjik",
    alt: "Spor, yol, güne başlangıç",
    renk: "#ff6b3d",
    g: { 152: 1, 464: 1.2, 113: 0.8, 106: 0.6, 116: 0.7 },
    arti: [
      "energetic",
      "hard rock",
      "punk",
      "metal",
      "heavy metal",
      "edm",
      "techno",
      "drum and bass",
      "upbeat",
      "hardcore",
      "nu metal",
      "alternative metal",
      "workout",
      "rock",
      "power metal",
      "garage rock",
    ],
    eksi: [
      "ambient",
      "sad",
      "acoustic",
      "classical",
      "slowcore",
      "jazz",
      "lo-fi",
      "chill",
    ],
  },
  sakin: {
    ad: "Sakin",
    alt: "Yavaşla, nefes al",
    renk: "#7fc8a9",
    g: { 129: 1, 98: 0.8, 466: 0.9, 169: 0.6, 165: 0.6, 173: 0.5 },
    arti: [
      "chill",
      "ambient",
      "acoustic",
      "downtempo",
      "lo-fi",
      "chillout",
      "calm",
      "dream pop",
      "bossa nova",
      "soft rock",
      "folk",
      "singer-songwriter",
      "jazz",
      "easy listening",
      "indie folk",
    ],
    eksi: [
      "metal",
      "hardcore",
      "punk",
      "edm",
      "techno",
      "trap",
      "hard rock",
      "heavy metal",
    ],
  },
  huzunlu: {
    ad: "Hüzünlü",
    alt: "Biraz içine dön",
    renk: "#8aa1ff",
    g: { 153: 0.8, 466: 0.6, 85: 0.4 },
    arti: [
      "melancholic",
      "melancholy",
      "sad",
      "slowcore",
      "emo",
      "arabesk",
      "depressive",
      "sadcore",
      "dark",
      "ballad",
      "post-rock",
      "shoegaze",
      "singer-songwriter",
      "blues",
    ],
    eksi: ["party", "dance", "house", "disco", "happy", "reggaeton", "edm"],
  },
  odak: {
    ad: "Odak",
    alt: "Ders, iş, sözsüz akış",
    renk: "#e5c35c",
    g: { 98: 1.2, 173: 1, 129: 0.5, 106: 0.4 },
    arti: [
      "instrumental",
      "ambient",
      "post-rock",
      "lo-fi",
      "soundtrack",
      "classical",
      "minimal",
      "piano",
      "modern classical",
      "neoclassical",
      "idm",
      "chillhop",
      "electronic",
      "jazz",
    ],
    eksi: ["rap", "hip hop", "metal", "pop", "trap", "arabesk", "dance-pop"],
  },
  parti: {
    ad: "Parti",
    alt: "Sesi aç",
    renk: "#ff5fa2",
    g: { 113: 1.2, 132: 0.8, 116: 0.8, 197: 0.8, 144: 0.5, 165: 0.5, 106: 0.6 },
    arti: [
      "dance",
      "party",
      "house",
      "disco",
      "club",
      "reggaeton",
      "funk",
      "dance-pop",
      "edm",
      "pop",
      "hip hop",
      "electropop",
    ],
    eksi: ["sad", "ambient", "classical", "slowcore", "doom metal", "folk"],
  },
  gece: {
    ad: "Gece",
    alt: "Saat 2, ışıklar kapalı",
    renk: "#b48cff",
    g: { 85: 0.6, 106: 0.6, 129: 0.5, 165: 0.5 },
    arti: [
      "night",
      "dark",
      "synthwave",
      "trip hop",
      "dream pop",
      "darkwave",
      "post-punk",
      "new wave",
      "shoegaze",
      "downtempo",
      "r&b",
      "jazz",
    ],
    eksi: ["kids", "children", "party"],
    gece: true,
  },
};

// ---------- random ----------
export function rng(seed) {
  let a = typeof seed === "number" ? seed : hashStr(String(seed));
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { y: t.getUTCFullYear(), w: Math.ceil(((t - y0) / 86400000 + 1) / 7) };
}

// ---------- the graph ----------
export async function buildGraph(profile, prefs, api, onStep = () => {}) {
  const sevme = prefs.sevme || {};
  const sev = prefs.sev || {};
  const top = profile.artists.slice(0, SEED_N + 10);
  const maxScore = Math.max(0.01, ...top.map((a) => a.score));
  onStep("Sanatçıların eşleniyor", 0);
  let done = 0;
  const resolved = await Promise.all(
    top.map(async (a) => {
      const r = a.dz
        ? { id: a.dz, name: a.n, img: a.img || "", fans: a.fans || 0 }
        : await api.sanatci(a.n).catch(() => null);
      onStep("Sanatçıların eşleniyor", ++done / top.length);
      return r && r.id ? { ...a, id: r.id, img: r.img, fans: r.fans } : null;
    }),
  );
  const seeds = [];
  const seen = new Set();
  for (const s of resolved) {
    if (!s || seen.has(s.id) || sevme[s.id]) continue;
    seen.add(s.id);
    seeds.push({
      ...s,
      w: 0.25 + (0.75 * Math.max(0, s.score)) / maxScore,
      own: true,
    });
    if (seeds.length >= SEED_N) break;
  }
  // Liked artists from the lists become seeds too.
  for (const [id, v] of Object.entries(sev)) {
    if (seen.has(+id)) continue;
    seen.add(+id);
    seeds.push({
      id: +id,
      n: v.n,
      k: norm(v.n),
      img: v.img || "",
      fans: 0,
      w: 0.8,
      own: false,
      night: 0,
    });
  }

  const G = {
    profile,
    seeds,
    seedIds: new Set(seeds.map((s) => s.id)),
    known: new Set(profile.known),
    cands: new Map(),
    kart: new Map(),
  };
  done = 0;
  onStep("Benzer sanatçılar toplanıyor", 0);
  await Promise.all(
    seeds.map(async (s) => {
      const r = await api.benzer(s.id).catch(() => ({ data: [] }));
      onStep("Benzer sanatçılar toplanıyor", ++done / seeds.length);
      r.data.forEach((a, i) => {
        if (sevme[a.id]) return;
        let c = G.cands.get(a.id);
        if (!c) {
          c = {
            id: a.id,
            name: a.name,
            k: norm(a.name),
            img: a.img,
            fans: a.fans,
            w: 0,
            by: new Map(),
          };
          G.cands.set(a.id, c);
        }
        const add = s.w * (1 - i / 35);
        c.w += add;
        c.by.set(s.n, (c.by.get(s.n) || 0) + add);
      });
    }),
  );
  for (const c of G.cands.values())
    c.known = G.known.has(c.k) || G.seedIds.has(c.id);
  return G;
}

export function why(c) {
  const names = [...c.by].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  return names.slice(0, 2).join(", ");
}

// New artists, best first. derin: favour the less known. Keeps one seed from taking over.
export function rankNew(G, prefs = {}, { derin = false } = {}) {
  const sev = prefs.sev || {};
  const sevme = prefs.sevme || {};
  const list = [...G.cands.values()].filter((c) => !c.known && !sevme[c.id]);
  for (const c of list) {
    let s = c.w * (sev[c.id] ? 1.5 : 1);
    if (derin && c.fans > 20000) s /= 1 + Math.log10(c.fans / 20000);
    c.r = s;
  }
  list.sort((a, b) => b.r - a.r);
  const out = [];
  const used = new Map();
  const rest = [];
  for (const c of list) {
    const lead = [...c.by].sort((a, b) => b[1] - a[1])[0][0];
    const u = used.get(lead) || 0;
    if (u >= 3) {
      rest.push(c);
      continue;
    }
    used.set(lead, u + 1);
    out.push(c);
  }
  return out.concat(rest);
}

export async function ensureKart(G, ids, api) {
  await Promise.all(
    ids
      .filter((id) => !G.kart.has(id))
      .map((id) =>
        api
          .kart(id)
          .then((k) => G.kart.set(id, k))
          .catch(() => G.kart.set(id, { id, tracks: [], genres: [] })),
      ),
  );
}

// ---------- moods ----------
const words = (t) => t.split(/[\s-]+/);
export function moodScore(G, art, moodKey, tagsOf) {
  const m = MOODS[moodKey];
  const k = G.kart.get(art.id);
  let s = 0;
  let g = 0;
  for (const gen of (k && k.genres) || []) g += m.g[gen.id] || 0;
  s += Math.min(1.5, g);
  const tags = tagsOf(art.n || art.name) || [];
  let plus = 0;
  let minus = 0;
  tags.forEach((t, r) => {
    const hit = (list) =>
      list.some((p) => t === p || (!p.includes(" ") && words(t).includes(p)));
    if (hit(m.arti)) plus += Math.max(0.3, 1 - r * 0.08) * 0.8;
    if (hit(m.eksi)) minus += Math.max(0.4, 1 - r * 0.08);
  });
  s += Math.min(2, plus) - Math.min(2, minus);
  if (m.gece && art.night) s += art.night * 3;
  return s;
}

// ---------- tracks ----------
const spotifyUrl = (uri) =>
  uri && uri.startsWith("spotify:track:")
    ? "https://open.spotify.com/track/" + uri.slice(14)
    : "";

export function newTrack(G, c, t, neden) {
  return {
    key: "dz" + t.id,
    t: t.t,
    a: c.name,
    aid: c.id,
    img: t.img || c.img,
    dz: t.id,
    uri: "",
    sp: "",
    yeni: !c.known,
    neden,
  };
}

export function ownTracks(G, seed, n) {
  const mine = G.profile.tracks.filter(
    (t) => t.k.startsWith(seed.k + "|") && (t.p > 0 || t.lib),
  );
  return mine.slice(0, n).map((t) => ({
    key: "sp" + t.k,
    t: t.s,
    a: t.a,
    aid: seed.id,
    img: seed.img,
    dz: null,
    uri: t.uri,
    sp: spotifyUrl(t.uri),
    yeni: false,
    neden: t.p ? `${t.p} kez dinledin` : "Kitaplığında",
  }));
}

function seedTracks(G, seed, n) {
  const own = ownTracks(G, seed, n);
  if (own.length) return own;
  const k = G.kart.get(seed.id);
  return ((k && k.tracks) || []).slice(0, n).map((t) => ({
    ...newTrack(
      G,
      { ...seed, name: seed.n, known: true },
      t,
      "Sevdiğin sanatçı",
    ),
    yeni: false,
  }));
}

function interleave(a, b, pattern = [1, 1, 0]) {
  const out = [];
  let i = 0;
  let j = 0;
  let p = 0;
  while (i < a.length || j < b.length) {
    const takeA = pattern[p++ % pattern.length] === 1;
    if ((takeA && i < a.length) || j >= b.length) out.push(a[i++]);
    else out.push(b[j++]);
  }
  return out;
}

function shuffle(arr, r) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Picks from a ranked list with a soft bias to the top (stable for a given seed).
function softPick(list, n, r, weight = (x) => x.r || x.w || 1) {
  const keyed = list.map((x) => ({
    x,
    k: Math.pow(r(), 1 / Math.max(1e-6, weight(x))),
  }));
  return keyed
    .sort((a, b) => b.k - a.k)
    .slice(0, n)
    .map((o) => o.x);
}

const NEW_SHARE = 0.6; // the brief asks for at least 30 %

export function moodList(G, prefs, moodKey, tagsOf, { n = 25, salt = 0 } = {}) {
  const r = rng(`${moodKey}|${G.profile.made}|${salt}`);
  const thr = 0.6;
  const fresh = rankNew(G, prefs)
    .slice(0, 90)
    .map((c) => ({ c, m: moodScore(G, c, moodKey, tagsOf) }))
    .filter((o) => o.m >= thr && G.kart.get(o.c.id)?.tracks?.length);
  const mine = G.seeds
    .map((s) => ({ s, m: moodScore(G, s, moodKey, tagsOf) }))
    .filter((o) => o.m >= thr);
  const nNew = Math.min(fresh.length, Math.ceil(n * NEW_SHARE));
  const pickNew = softPick(fresh, nNew, r, (o) => o.c.r * (0.5 + o.m));
  const newT = pickNew.map((o) => {
    const ts = G.kart.get(o.c.id).tracks;
    const t = ts[Math.floor(r() * Math.min(3, ts.length))];
    return newTrack(G, o.c, t, "Şunlara yakın: " + why(o.c));
  });
  const nOld = n - newT.length;
  const pickOld = softPick(
    mine,
    Math.ceil(nOld / 1.5),
    r,
    (o) => o.s.w * (0.5 + o.m),
  );
  let oldT = [];
  for (const o of pickOld)
    oldT.push(...shuffle(seedTracks(G, o.s, 3), r).slice(0, 2));
  oldT = oldT.slice(0, nOld);
  return interleave(shuffle(newT, r), shuffle(oldT, r)).slice(0, n);
}

export function genreList(G, prefs, genreId, { n = 25, salt = 0 } = {}) {
  const r = rng(`tur${genreId}|${G.profile.made}|${salt}`);
  const has = (id) =>
    (G.kart.get(id)?.genres || []).some((g) => g.id === genreId);
  const fresh = rankNew(G, prefs)
    .slice(0, 90)
    .filter((c) => has(c.id) && G.kart.get(c.id).tracks.length);
  const mine = G.seeds.filter((s) => has(s.id));
  const newT = softPick(fresh, Math.ceil(n * NEW_SHARE), r).map((c) => {
    const ts = G.kart.get(c.id).tracks;
    return newTrack(
      G,
      c,
      ts[Math.floor(r() * Math.min(3, ts.length))],
      "Şunlara yakın: " + why(c),
    );
  });
  let oldT = [];
  for (const s of softPick(mine, 10, r, (s) => s.w))
    oldT.push(...shuffle(seedTracks(G, s, 3), r).slice(0, 2));
  oldT = oldT.slice(0, n - newT.length);
  return interleave(shuffle(newT, r), shuffle(oldT, r)).slice(0, n);
}

// The week's discovery: only artists never heard, one song each, the same all week.
export function weekList(G, prefs, { n = 20, when = new Date() } = {}) {
  const { y, w } = isoWeek(when);
  const r = rng(`hafta${y}-${w}|${G.profile.made}`);
  const fresh = rankNew(G, prefs)
    .slice(0, WEEK_POOL)
    .filter((c) => G.kart.get(c.id)?.tracks?.length);
  return softPick(fresh, n, r).map((c) => {
    const ts = G.kart.get(c.id).tracks;
    return newTrack(
      G,
      c,
      ts[Math.floor(r() * Math.min(4, ts.length))],
      "Şunlara yakın: " + why(c),
    );
  });
}

// Genres of the listener (from the seeds), weighted.
export function myGenres(G) {
  const m = new Map();
  for (const s of G.seeds) {
    for (const g of G.kart.get(s.id)?.genres || []) {
      const e = m.get(g.id) || { id: g.id, name: g.name, w: 0, n: 0 };
      e.w += s.w;
      e.n++;
      m.set(g.id, e);
    }
  }
  return [...m.values()].sort((a, b) => b.w - a.w);
}
