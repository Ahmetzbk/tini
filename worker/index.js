// Tını - Cloudflare Worker: serves the static site and a small cached proxy to open music data.
// No Spotify API is used; the visitor's own Spotify export is read in the browser.
//   GET /api/sanatci?ad=<name>    -> best Deezer artist for a name {id,name,img,fans}
//   GET /api/ara?q=<text>         -> artist search (quick start)
//   GET /api/benzer/<id>          -> related artists
//   GET /api/kart/<id>            -> top tracks + genres of an artist
//   GET /api/etiket?ad=<name>     -> MusicBrainz tags of an artist (mood hints)
//   GET /api/bul?a=<artist>&t=<title> -> a Deezer track for a song from the history
//   GET /api/dinle/<trackId>      -> 302 to a fresh 30 s preview

const DZ = "https://api.deezer.com/";
const MB = "https://musicbrainz.org/ws/2/";
const UA = "Tini/0.1 (music recommendations from a listener's own export)";

const json = (data, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    },
  });

export const norm = (s) =>
  String(s || "")
    .toLocaleLowerCase("tr")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^the /, "")
    .trim();

async function cached(ctx, key, maxAge, produce) {
  const cache = caches.default;
  const req = new Request("https://cache.tini/" + key);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await produce();
  if (res.ok) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set("cache-control", `public, max-age=${maxAge}`);
    ctx.waitUntil(cache.put(req, copy));
  }
  return res;
}

// Deezer answers quota errors with 200 and {error:{code:4}}; wait once and retry.
async function dz(path) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(DZ + path, {
      headers: { accept: "application/json", "accept-language": "tr" },
    });
    if (!r.ok) throw new Error("deezer " + r.status);
    const d = await r.json();
    if (d && d.error) {
      if (d.error.code === 4 && i < 2) {
        await new Promise((res) => setTimeout(res, 700 * (i + 1)));
        continue;
      }
      if (d.error.code === 800) return null; // no data
      throw new Error("deezer " + (d.error.message || d.error.code));
    }
    return d;
  }
  throw new Error("deezer busy");
}

const artistOut = (a) => ({
  id: a.id,
  name: a.name,
  img: a.picture_medium || "",
  fans: a.nb_fan || 0,
});

async function sanatci(name, ctx) {
  const n = norm(name);
  if (!n || n.length > 120) return json({ error: "ad" }, 400);
  return cached(ctx, "sanatci/" + encodeURIComponent(n), 2592000, async () => {
    const d = await dz(
      "search/artist?limit=10&q=" +
        encodeURIComponent(String(name).slice(0, 120)),
    );
    const list = (d && d.data) || [];
    const same = list.filter((a) => norm(a.name) === n);
    const pick = same.sort((a, b) => b.nb_fan - a.nb_fan)[0] || null;
    // Loose match only when the first hit is clearly the same name.
    const loose =
      !pick &&
      list[0] &&
      (norm(list[0].name).startsWith(n) || n.startsWith(norm(list[0].name))) &&
      Math.abs(norm(list[0].name).length - n.length) <= 4
        ? list[0]
        : null;
    const a = pick || loose;
    return json(a ? artistOut(a) : { id: null, name }, 200, 2592000);
  });
}

async function ara(q, ctx) {
  const t = String(q || "")
    .trim()
    .slice(0, 80);
  if (!t) return json({ data: [] });
  return cached(ctx, "ara/" + encodeURIComponent(norm(t)), 86400, async () => {
    const d = await dz("search/artist?limit=8&q=" + encodeURIComponent(t));
    return json({ data: ((d && d.data) || []).map(artistOut) }, 200, 86400);
  });
}

async function benzer(id, ctx) {
  return cached(ctx, "benzer/" + id, 604800, async () => {
    const d = await dz(`artist/${id}/related?limit=30`);
    return json({ data: ((d && d.data) || []).map(artistOut) }, 200, 604800);
  });
}

const trackOut = (t) => ({
  id: t.id,
  t: t.title_short || t.title,
  a: t.artist && t.artist.name,
  aid: t.artist && t.artist.id,
  al: t.album && t.album.title,
  alid: t.album && t.album.id,
  img: (t.album && t.album.cover_medium) || "",
  dur: t.duration || 0,
  rank: t.rank || 0,
});

async function kart(id, ctx) {
  return cached(ctx, "kart/" + id, 259200, async () => {
    const top = await dz(`artist/${id}/top?limit=6`);
    const tracks = ((top && top.data) || []).map(trackOut);
    // Genres from the album of the most played track.
    const albums = [
      ...new Set(tracks.map((t) => t.alid).filter(Boolean)),
    ].slice(0, 1);
    const genres = new Map();
    for (const al of albums) {
      const d = await dz("album/" + al).catch(() => null);
      for (const g of (d && d.genres && d.genres.data) || [])
        genres.set(g.id, g.name);
    }
    return json(
      {
        id: +id,
        tracks,
        genres: [...genres].map(([gid, name]) => ({ id: gid, name })),
      },
      200,
      259200,
    );
  });
}

// MusicBrainz asks for 1 request a second per client; misses are not cached.
async function etiket(name, ctx) {
  const n = norm(name);
  if (!n) return json({ error: "ad" }, 400);
  return cached(ctx, "etiket/" + encodeURIComponent(n), 2592000, async () => {
    const q = `artist:"${String(name).replace(/"/g, "").slice(0, 100)}"`;
    const r = await fetch(
      MB + "artist/?fmt=json&limit=3&query=" + encodeURIComponent(q),
      { headers: { "user-agent": UA, accept: "application/json" } },
    );
    if (!r.ok) return json({ tags: [], error: "mb " + r.status }, 503);
    const d = await r.json();
    const a = (d.artists || []).find((x) => norm(x.name) === n);
    const tags = a
      ? (a.tags || [])
          .filter((t) => t.count > 0)
          .sort((x, y) => y.count - x.count)
          .slice(0, 12)
          .map((t) => t.name.toLowerCase())
      : [];
    return json({ tags, country: (a && a.country) || "" }, 200, 2592000);
  });
}

async function bul(a, t, ctx) {
  const an = norm(a);
  const tn = norm(t);
  if (!an || !tn) return json({ error: "ad" }, 400);
  return cached(
    ctx,
    "bul/" + encodeURIComponent(an + "|" + tn),
    2592000,
    async () => {
      const q = `artist:"${String(a).replace(/"/g, "")}" track:"${String(t).replace(/"/g, "")}"`;
      let d = await dz("search/track?limit=5&q=" + encodeURIComponent(q));
      let list = (d && d.data) || [];
      if (!list.length) {
        d = await dz(
          "search/track?limit=5&q=" +
            encodeURIComponent(`${a} ${t}`.slice(0, 150)),
        );
        list = (d && d.data) || [];
      }
      const hit =
        list.find((x) => norm(x.artist && x.artist.name) === an) || null;
      return json(hit ? trackOut(hit) : { id: null }, 200, 2592000);
    },
  );
}

// ---------- "like this one": a song or an album as the seed ----------
const year = (s) => (/^\d{4}/.test(s || "") ? +s.slice(0, 4) : null);

async function arama(q, ctx) {
  const t = String(q || "")
    .trim()
    .slice(0, 80);
  if (!t) return json({ tracks: [], albums: [] });
  return cached(
    ctx,
    "arama/" + encodeURIComponent(norm(t)),
    86400,
    async () => {
      const [tr, al] = await Promise.all([
        dz("search/track?limit=8&q=" + encodeURIComponent(t)),
        dz("search/album?limit=6&q=" + encodeURIComponent(t)),
      ]);
      return json(
        {
          tracks: ((tr && tr.data) || []).map(trackOut),
          albums: ((al && al.data) || []).map((a) => ({
            id: a.id,
            t: a.title,
            a: a.artist && a.artist.name,
            aid: a.artist && a.artist.id,
            img: a.cover_medium || "",
            n: a.nb_tracks || 0,
            tur: a.record_type || "album",
          })),
        },
        200,
        86400,
      );
    },
  );
}

// One track with its tempo (bpm), loudness (gain) and year.
async function sarki(id, ctx) {
  return cached(ctx, "sarki/" + id, 2592000, async () => {
    const t = await dz("track/" + id);
    if (!t || !t.id) return json({ id: null }, 404);
    return json(
      {
        ...trackOut(t),
        bpm: t.bpm || 0,
        gain: typeof t.gain === "number" ? t.gain : null,
        yil: year(t.release_date),
      },
      200,
      2592000,
    );
  });
}

// The artist's radio: Deezer's own mix of that artist and similar ones.
async function radyo(id, ctx) {
  return cached(ctx, "radyo/" + id, 86400, async () => {
    const d = await dz(`artist/${id}/radio?limit=40`);
    return json({ data: ((d && d.data) || []).map(trackOut) }, 200, 86400);
  });
}

async function albumx(id, ctx) {
  return cached(ctx, "albumx/" + id, 2592000, async () => {
    const a = await dz("album/" + id);
    if (!a || !a.id) return json({ id: null }, 404);
    return json(
      {
        id: a.id,
        t: a.title,
        a: a.artist && a.artist.name,
        aid: a.artist && a.artist.id,
        img: a.cover_medium || "",
        yil: year(a.release_date),
        genres: ((a.genres && a.genres.data) || []).map((g) => ({
          id: g.id,
          name: g.name,
        })),
        tracks: ((a.tracks && a.tracks.data) || [])
          .slice(0, 30)
          .map((t) => t.id),
      },
      200,
      2592000,
    );
  });
}

async function dinle(id) {
  const d = await dz("track/" + id);
  if (!d || !d.preview) return json({ error: "onizleme-yok" }, 404);
  return new Response(null, {
    status: 302,
    headers: { location: d.preview, "cache-control": "no-store" },
  });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (req.method !== "GET") return json({ error: "yalniz-get" }, 405);
    const p = url.pathname.slice(5);
    const q = url.searchParams;
    let m;
    try {
      if (p === "sanatci") return await sanatci(q.get("ad"), ctx);
      if (p === "ara") return await ara(q.get("q"), ctx);
      if (p === "etiket") return await etiket(q.get("ad"), ctx);
      if (p === "bul") return await bul(q.get("a"), q.get("t"), ctx);
      if ((m = /^benzer\/(\d{1,12})$/.exec(p))) return await benzer(m[1], ctx);
      if ((m = /^kart\/(\d{1,12})$/.exec(p))) return await kart(m[1], ctx);
      if ((m = /^dinle\/(\d{1,14})$/.exec(p))) return await dinle(m[1]);
      if (p === "arama") return await arama(q.get("q"), ctx);
      if ((m = /^sarki\/(\d{1,14})$/.exec(p))) return await sarki(m[1], ctx);
      if ((m = /^radyo\/(\d{1,12})$/.exec(p))) return await radyo(m[1], ctx);
      if ((m = /^albumx\/(\d{1,12})$/.exec(p))) return await albumx(m[1], ctx);
      return json({ error: "yok" }, 404);
    } catch (e) {
      return json({ error: "kaynak", detail: String(e && e.message) }, 503);
    }
  },
};
