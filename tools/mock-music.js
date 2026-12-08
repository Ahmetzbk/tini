// Deterministic stand-ins for Deezer and MusicBrainz (tests and offline work).
// A small world of 400 artists; related lists overlap so the engine has something to rank.

const GENRES = [
  [152, "Rock"],
  [132, "Pop"],
  [116, "Rap/Hip Hop"],
  [106, "Elektronik"],
  [85, "Alternatif"],
  [129, "Caz"],
  [98, "Klasik"],
  [113, "Dans"],
  [466, "Folk"],
  [464, "Metal"],
];
const TAGS = [
  ["melancholic", "sad", "indie"],
  ["chill", "ambient", "downtempo"],
  ["energetic", "hard rock"],
  ["dance", "party", "house"],
  ["instrumental", "classical", "soundtrack"],
  ["acoustic", "singer-songwriter"],
];

const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
};
const WORLD = Array.from({ length: 400 }, (_, i) => ({
  id: 1000 + i,
  name: `Sanatçı ${String(i + 1).padStart(3, "0")}`,
}));
const byId = new Map(WORLD.map((a) => [a.id, a]));
const extra = new Map(); // names from the tests' history

function artistFor(name) {
  const w = WORLD.find((a) => a.name.toLowerCase() === name.toLowerCase());
  if (w) return w;
  if (/^yok /i.test(name)) return null; // "Yok ..." is never found
  const id = 100000 + (hash(name.toLowerCase()) % 800000);
  const a = { id, name };
  extra.set(id, a);
  return a;
}
const pic = (id) => `/favicon.svg?a=${id}`;
const out = (a) => ({
  id: a.id,
  name: a.name,
  picture_medium: pic(a.id),
  nb_fan: (hash("f" + a.id) % 2000000) + 500,
});
const track = (aid, k) => {
  const a = byId.get(aid) || extra.get(aid) || { id: aid, name: "?" };
  return {
    id: aid * 10 + k,
    title: `${a.name} Şarkı ${k + 1}`,
    title_short: `${a.name} Şarkı ${k + 1}`,
    duration: 180 + k * 7,
    rank: 900000 - k * 1000,
    preview: "https://cdnt-preview.dzcdn.net/mock.mp3",
    artist: { id: a.id, name: a.name },
    album: { id: aid * 10, title: `${a.name} Albüm`, cover_medium: pic(aid) },
    // Tempo by artist neighbourhood (near ids play near tempos), 0 for one in seven (Deezer often lacks it).
    bpm: hash("b" + aid + k) % 7 === 0 ? 0 : 80 + ((aid % 60) * 1.5 + k * 2),
    gain: -8 - (aid % 5),
    release_date: `${1995 + (aid % 30)}-05-01`,
  };
};
const ok = (d) =>
  new Response(JSON.stringify(d), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

export function mockDeezer(url) {
  const p = url.pathname.replace(/^\//, "");
  const q = url.searchParams.get("q") || "";
  let m;
  if (p === "search/artist") {
    const a = artistFor(q.trim());
    const sim = WORLD.filter((w) =>
      w.name.toLowerCase().includes(q.toLowerCase()),
    ).slice(0, 7);
    return ok({ data: [a, ...sim].filter(Boolean).map(out) });
  }
  if (p === "search/track") {
    const am = /artist:"([^"]+)"/.exec(q);
    const a = am ? artistFor(am[1]) : artistFor(q.trim());
    return ok({ data: a ? [0, 1, 2].map((k) => track(a.id, k)) : [] });
  }
  if (p === "search/album") {
    const a = artistFor(q.trim());
    return ok({
      data: a
        ? [
            {
              id: a.id * 10,
              title: `${a.name} Albüm`,
              nb_tracks: 6,
              record_type: "album",
              cover_medium: pic(a.id),
              artist: { id: a.id, name: a.name },
            },
          ]
        : [],
    });
  }
  if ((m = /^artist\/(\d+)\/radio$/.exec(p))) {
    // The artist's own songs mixed with neighbours' (like Deezer's radio).
    const id = +m[1];
    const base = id >= 100000 ? 1000 + (id % 60) : id;
    const list = [];
    for (let i = 0; i < 40; i++) {
      const rid =
        i % 5 === 0
          ? id
          : Math.min(1399, Math.max(1000, base + ((i * 7) % 41) - 20));
      list.push(track(rid, i % 6));
    }
    return ok({ data: list });
  }
  if ((m = /^artist\/(\d+)\/related$/.exec(p))) {
    const id = +m[1];
    let s = hash("r" + id);
    const seen = new Set([id]);
    const list = [];
    // A neighbourhood: mostly near ids so seeds share neighbours.
    const base = id >= 100000 ? 1000 + (id % 60) : id;
    while (list.length < 25) {
      s = Math.imul(s, 1103515245) + 12345;
      const off = ((s >>> 8) % 60) - 30;
      const rid = Math.min(1399, Math.max(1000, base + off));
      if (seen.has(rid)) continue;
      seen.add(rid);
      list.push(byId.get(rid));
    }
    return ok({ data: list.map(out) });
  }
  if ((m = /^artist\/(\d+)\/top$/.exec(p)))
    return ok({ data: [0, 1, 2, 3, 4, 5].map((k) => track(+m[1], k)) });
  if ((m = /^album\/(\d+)$/.exec(p))) {
    const aid = Math.floor(+m[1] / 10);
    const g = GENRES[hash("g" + aid) % GENRES.length];
    const a = byId.get(aid) || extra.get(aid) || { id: aid, name: "?" };
    return ok({
      id: +m[1],
      title: `${a.name} Albüm`,
      cover_medium: pic(aid),
      release_date: `${1995 + (aid % 30)}-05-01`,
      artist: { id: a.id, name: a.name },
      genres: { data: [{ id: g[0], name: g[1] }] },
      tracks: { data: [0, 1, 2, 3, 4, 5].map((k) => ({ id: aid * 10 + k })) },
    });
  }
  if ((m = /^track\/(\d+)$/.exec(p)))
    return ok(track(Math.floor(+m[1] / 10), +m[1] % 10));
  return ok({ error: { code: 800, message: "no data" } });
}

export function mockMusicBrainz(url) {
  const q = url.searchParams.get("query") || "";
  const name = (/artist:"([^"]+)"/.exec(q) || [])[1] || "";
  const tags = TAGS[hash("t" + name.toLowerCase()) % TAGS.length];
  return ok({
    artists: [
      {
        name,
        country: "TR",
        tags: tags.map((t, i) => ({ name: t, count: 5 - i })),
      },
    ],
  });
}
