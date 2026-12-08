// node test/run.js [--no-browser]
// Unit checks (ZIP, export parsing, profile, engine, Worker) and an end-to-end run in headless
// Chrome against tools/dev-server.js (mock Deezer/MusicBrainz). Screenshots go to test/shots/.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeExport, makeZip, makeTakeout } from "./fixture.js";
import { mockDeezer, mockMusicBrainz } from "../tools/mock-music.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, name) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${name}`);
  if (!cond) fails++;
};
function finish() {
  console.log(fails ? `\n${fails} FAIL` : "\nall ok");
  process.exit(fails ? 1 : 0);
}

// ---------- worker with mocks ----------
globalThis.caches = {
  default: { match: async () => undefined, put: async () => {} },
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  if (url.hostname === "api.deezer.com") return mockDeezer(url);
  if (url.hostname === "musicbrainz.org") return mockMusicBrainz(url);
  return realFetch(input, init);
};
const { default: worker, norm: wnorm } = await import("../worker/index.js");
const call = async (p) => {
  const r = await worker.fetch(
    new Request("http://x/api/" + p),
    {},
    { waitUntil() {} },
  );
  return {
    status: r.status,
    body: r.status === 302 ? r.headers.get("location") : await r.json(),
  };
};
ok(wnorm("Mor ve Ötesi") === "mor ve otesi", "norm: Turkish letters");
ok(
  wnorm("SIMGE") === "simge" && wnorm("The Beatles") === "beatles",
  "norm: dotless i and 'the'",
);
let r = await call("sanatci?ad=Duman");
ok(
  r.status === 200 && r.body.id && r.body.name === "Duman",
  "worker: artist resolved",
);
r = await call("sanatci?ad=" + encodeURIComponent("Yok Böyle Biri"));
ok(
  r.status === 200 && r.body.id === null,
  "worker: unknown artist gives id null",
);
r = await call("benzer/1050");
ok(r.body.data.length === 25 && r.body.data[0].name, "worker: related artists");
r = await call("kart/1050");
ok(
  r.body.tracks.length === 6 && r.body.genres.length === 1,
  "worker: top tracks + genres",
);
ok(
  !("preview" in r.body.tracks[0]),
  "worker: no expiring preview links cached",
);
r = await call("dinle/10500");
ok(r.status === 302 && /mp3/.test(r.body), "worker: preview redirect");
r = await call("etiket?ad=Duman");
ok(
  Array.isArray(r.body.tags) && r.body.tags.length > 0,
  "worker: MusicBrainz tags",
);
r = await call("bul?a=Duman&t=Bal");
ok(r.body.id, "worker: finds a history song on Deezer");
r = await call("kart/abc");
ok(r.status === 404, "worker: bad path refused");

// ---------- parsing ----------
const { unzip } = await import("../public/js/zip.js");
const { readExport } = await import("../public/js/parse.js");
const { buildProfile, forgotten, pickProfile } =
  await import("../public/js/profil.js");
const zipBuf = makeZip(makeExport());
const files = await unzip(
  zipBuf.buffer.slice(zipBuf.byteOffset, zipBuf.byteOffset + zipBuf.byteLength),
);
ok(
  Object.keys(files).length === 8,
  "zip: 8 JSON files read (" + Object.keys(files).length + ")",
);
const parsed = readExport(files);
ok(parsed.kind === "genis", "parse: extended history detected");
ok(parsed.events.length > 400, "parse: events " + parsed.events.length);
ok(!parsed.events.some((e) => !e.s), "parse: podcast rows dropped");
ok(
  parsed.events.some((e) => e.s === "Yeni Yıl"),
  "parse: account rows after the extended end are kept",
);
ok(
  parsed.library.length === 2 && parsed.playlists.length === 1,
  "parse: library and playlists",
);
const accOnly = readExport(makeExport({ extended: false }));
ok(
  accOnly.kind === "hesap" && accOnly.events.length === 2,
  "parse: account data alone",
);

// ---------- YouTube Music (Google Takeout) ----------
const Y = await import("../public/js/youtube.js");
ok(
  Y.cleanArtist("Duman - Topic") === "Duman" &&
    Y.cleanArtist("TarkanVEVO") === "Tarkan",
  "yt: channel names cleaned",
);
ok(
  Y.stripLabels([
    "Watched A b",
    "Watched C",
    "Watched D e f",
    "Watched G",
    "Watched H",
  ]).join("|") === "A b|C|D e f|G|H",
  "yt: English label stripped",
);
ok(
  Y.stripLabels([
    "A b izlendi",
    "C izlendi",
    "D izlendi",
    "E f izlendi",
    "G izlendi",
    "Tek",
  ]).join("|") === "A b|C|D|E f|G|Tek",
  "yt: a label at the end stripped (any language)",
);
ok(
  Y.stripLabels([
    "Bir Şarkı",
    "İki Şarkı",
    "Üç Şarkı",
    "Dört Şarkı",
    "Beş Şarkı",
  ]).length === 5,
  "yt: short lists keep their titles",
);
const trT = Y.parseTakeoutDate("1 Ara 2024 22:30:05 GMT+03:00");
ok(trT === Date.UTC(2024, 11, 1, 19, 30, 5), "yt: Turkish HTML date");
const enT = Y.parseTakeoutDate("Dec 1, 2024, 10:30:05 PM GMT+03:00");
ok(enT === Date.UTC(2024, 11, 1, 19, 30, 5), "yt: English HTML date");
const ytJ = readExport(makeTakeout());
ok(ytJ.kind === "youtube", "yt: Takeout detected");
ok(
  ytJ.events.length === 151,
  "yt: music plays kept, vlog and removed video dropped (" +
    ytJ.events.length +
    ")",
);
ok(
  ytJ.events.every((e) => !/^Watched/.test(e.s)),
  "yt: titles clean",
);
ok(
  ytJ.events.some((e) => e.a === "Sanatçı 077"),
  "yt: VEVO video counted for its artist",
);
ok(
  ytJ.events.every((e) => e.uri.startsWith("yt:")),
  "yt: video ids kept for links",
);
ok(ytJ.events[0].t < ytJ.events[ytJ.events.length - 1].t, "yt: oldest first");
ok(
  ytJ.library.length === 2 &&
    ytJ.library[0].s === "Kayıtlı, Şarkı" &&
    ytJ.library[0].a === "Sanatçı 251",
  "yt: library CSV",
);
const ytH = readExport(makeTakeout({ html: true }));
ok(
  ytH.events.length === 150,
  "yt: HTML history read (" + ytH.events.length + ")",
);
ok(
  ytH.events.every((e) => !/izlendi/.test(e.s) && e.a && Number.isFinite(e.t)),
  "yt: HTML titles, artists and dates",
);
const ytSame =
  ytH.events.map((e) => Math.floor(e.t / 1000)).join() ===
  ytJ.events
    .filter((e) => e.a !== "Sanatçı 077")
    .map((e) => Math.floor(e.t / 1000))
    .join();
ok(ytSame, "yt: HTML and JSON give the same times");
const PY = buildProfile(ytJ);
ok(
  PY.kind === "youtube" && PY.artists[0].n === "Duman",
  "yt: profile, top artist Duman",
);
ok(PY.yillar[2025] && PY.yillar[2025].p > 50, "yt: year in review data");
const ytZipFiles = makeTakeout();
const ytZip = makeZip(ytZipFiles);
const ytUn = await unzip(
  ytZip.buffer.slice(ytZip.byteOffset, ytZip.byteOffset + ytZip.byteLength),
  /\.(json|csv|html?)$/i,
);
ok(
  Object.keys(ytUn).length === 3,
  "yt: zip gives history, library and the archive page",
);

const P = buildProfile(parsed);
ok(
  P.artists[0].n === "Duman",
  "profile: top artist Duman (" + P.artists[0].n + ")",
);
ok(
  P.listens > 300 && P.skips > 20,
  `profile: listens ${P.listens}, skips ${P.skips}`,
);
ok(P.hours.reduce((a, b) => a + b) === P.listens, "profile: hours add up");
ok(P.known.includes("mor ve otesi"), "profile: known artists normalised");
ok(
  P.artists.find((a) => a.n === "Sanatçı 251").lib === 2,
  "profile: library counted",
);
const fg = forgotten(P);
ok(
  fg.some((t) => t.s === "Eski Aşk"),
  "profile: forgotten favourite found",
);
ok(
  JSON.stringify(P).length < 400000,
  "profile: small enough to keep (" + JSON.stringify(P).length + " B)",
);

// ---------- year in review ----------
const Yr = P.yillar;
ok(
  Yr[2023] && Yr[2024],
  "year: 2023 and 2024 (" + Object.keys(Yr).join(",") + ")",
);
const sumMs = Object.values(Yr).reduce((a, y) => a + y.ms, 0);
ok(sumMs === P.totalMs, "year: minutes add up to the total");
ok(Yr[2023].firstYear && !Yr[2024].firstYear, "year: first year marked");
ok(Yr[2023].artists[0].ms >= Yr[2023].artists[1].ms, "year: artists by time");
ok(
  Yr[2024].wrap.ms <= Yr[2024].ms && Yr[2024].wrap.artists.length === 5,
  "year: Wrapped window kept",
);
ok(
  Yr[2023].months.reduce((a, b) => a + b) === Yr[2023].ms,
  "year: months add up",
);
const { persona } = await import("../public/js/yilozet.js");
const hh = new Array(24).fill(0);
hh[1] = 9;
hh[14] = 3;
ok(persona(hh).ad === "Gece kuşu", "year: night listener named");

// What Wrapped does not show, on hand-made plays.
{
  const { yearStats } = await import("../public/js/profil.js");
  const at = (d, h, m = 0) => new Date(2025, 0, d, h, m).getTime();
  const ev = (t, a, s, ms = 200000, sk = false) => ({
    t,
    a,
    s,
    ms,
    sk,
    uri: "",
  });
  const E = [
    ev(at(1, 0, 12), "Duman", "Bal"),
    ev(at(1, 9), "Duman", "Bal"),
    ev(at(2, 9), "Gece", "Yol"),
    ev(at(2, 10), "Gece", "Yol"),
    ev(at(2, 11), "Gece", "Yol"),
    ev(at(2, 12), "Gece", "Yol"),
    ev(at(3, 2), "Duman", "Bal"),
    ev(at(3, 3), "Kalben", "Sen", 4000, true),
    ev(at(3, 4), "Kalben", "Sen", 4000, true),
    ev(at(3, 5), "Kalben", "Sen", 4000, true),
    ev(new Date(2025, 5, 1, 12).getTime(), "Duman", "Bal"),
  ];
  const X = yearStats(E)[2025].ek;
  ok(
    X.ilk.s === "Bal" && new Date(X.ilk.t).getMinutes() === 12,
    "extras: the year's first song",
  );
  ok(
    X.tekrar &&
      X.tekrar.s === "Yol" &&
      X.tekrar.n === 4 &&
      X.tekrar.d === "2025-01-02",
    "extras: most replays in a day",
  );
  ok(
    X.seri && X.seri.n === 3,
    "extras: longest run of days " + (X.seri && X.seri.n),
  );
  ok(X.sadik.n === "Duman" && X.sadik.ay === 2, "extras: most loyal artist");
  ok(
    X.atla && X.atla.s === "Sen" && X.atla.n === 3,
    "extras: most skipped song",
  );
  ok(Math.abs(X.atlaOran - 3 / 11) < 1e-9, "extras: skip rate");
  ok(Math.abs(X.gece - 2 / 8) < 1e-9, "extras: night share " + X.gece);
  ok(X.pay.n === "Duman", "extras: top artist's share");
}

// ---------- engine ----------
const M = await import("../public/js/motor.js");
const api = {
  sanatci: async (n) =>
    (await call("sanatci?ad=" + encodeURIComponent(n))).body,
  benzer: async (id) => (await call("benzer/" + id)).body,
  kart: async (id) => (await call("kart/" + id)).body,
  arama: async (q) => (await call("arama?q=" + encodeURIComponent(q))).body,
  sarki: async (id) => (await call("sarki/" + id)).body,
  radyo: async (id) => (await call("radyo/" + id)).body,
  albumx: async (id) => (await call("albumx/" + id)).body,
};
const steps = [];
const G = await M.buildGraph(P, {}, api, (s) => steps.push(s));
ok(G.seeds.length >= 10, "engine: seeds " + G.seeds.length);
ok(
  !G.seeds.some((s) => s.n === "Yok Böyle Biri"),
  "engine: unresolved artist skipped",
);
ok(steps.length > 5, "engine: progress reported");
const fresh = M.rankNew(G);
ok(fresh.length > 30, "engine: new artists " + fresh.length);
ok(
  fresh.every((c) => !P.known.includes(c.k)),
  "engine: 'new' never in the history",
);
ok(M.why(fresh[0]).length > 0, "engine: reason " + M.why(fresh[0]));
await M.ensureKart(
  G,
  [...fresh.slice(0, 60).map((c) => c.id), ...G.seeds.map((s) => s.id)],
  api,
);
const tagCache = new Map();
for (const n of [
  ...G.seeds.map((s) => s.n),
  ...fresh.slice(0, 90).map((c) => c.name),
]) {
  const j = await (
    await mockMusicBrainz(
      new URL("https://m/?query=" + encodeURIComponent(`artist:"${n}"`)),
    )
  ).json();
  tagCache.set(
    n,
    j.artists[0].tags.map((t) => t.name),
  );
}
const tags = (n) => tagCache.get(n) || null;
for (const key of Object.keys(M.MOODS)) {
  const L = M.moodList(G, {}, key, tags);
  const nNew = L.filter((t) => t.yeni).length;
  const per = new Map();
  L.forEach((t) => per.set(t.a, (per.get(t.a) || 0) + 1));
  ok(
    L.length >= 10 && nNew / L.length >= 0.3 && Math.max(...per.values()) <= 2,
    `mood ${key}: ${L.length} songs, ${nNew} new, max ${Math.max(...per.values())}/artist`,
  );
}
const L1 = M.moodList(G, {}, "sakin", tags);
const L2 = M.moodList(G, {}, "sakin", tags);
const L3 = M.moodList(G, {}, "sakin", tags, { salt: 1 });
ok(
  L1.map((t) => t.key).join() === L2.map((t) => t.key).join(),
  "mood: same list until refreshed",
);
ok(
  L1.map((t) => t.key).join() !== L3.map((t) => t.key).join(),
  "mood: refresh changes it",
);
ok(
  L1.some((t) => !t.yeni && t.sp),
  "mood: own songs carry a Spotify link",
);
const W = M.weekList(G, {});
ok(
  W.length === 20 && W.every((t) => t.yeni),
  "week: 20 songs, all new artists",
);
ok(new Set(W.map((t) => t.a)).size === 20, "week: one song per artist");
const W2 = M.weekList(G, {}, { when: new Date(Date.now() + 7 * 86400000) });
ok(
  W.map((t) => t.key).join() !== W2.map((t) => t.key).join(),
  "week: next week differs",
);
const genres = M.myGenres(G);
ok(genres.length >= 3, "genres: " + genres.map((g) => g.name).join(", "));
const GL = M.genreList(G, {}, genres[0].id);
ok(GL.length >= 8, "genre list: " + GL.length);

// Feedback: a disliked artist disappears; a liked one becomes a seed.
const bad = fresh[0];
const G2 = await M.buildGraph(P, { sevme: { [bad.id]: { n: bad.name } } }, api);
ok(
  !M.rankNew(G2, { sevme: { [bad.id]: 1 } }).some((c) => c.id === bad.id),
  "feedback: dislike hides the artist",
);
const good = fresh[5];
const G3 = await M.buildGraph(P, { sev: { [good.id]: { n: good.name } } }, api);
ok(
  G3.seeds.some((s) => s.id === good.id),
  "feedback: like adds a seed",
);
const quick = pickProfile([
  { id: 1050, name: "Sanatçı 051" },
  { id: 1200, name: "Sanatçı 201" },
  { id: 1300, name: "Sanatçı 301" },
]);
const GQ = await M.buildGraph(quick, {}, api);
ok(
  GQ.seeds.length === 3 && M.rankNew(GQ).length > 20,
  "quick start: picks alone give a graph",
);

// ---------- like this one ----------
{
  const B = await import("../public/js/benzer.js");
  ok(
    B.tempoNear(100, 100) === 1 &&
      B.tempoNear(100, 200) === 1 &&
      B.tempoNear(100, 160) === 0,
    "like: tempo near, half and double time count",
  );
  ok(B.tempoNear(0, 120) === null, "like: no tempo, no score");
  const found = await api.arama("Sanatçı 050");
  ok(
    found.tracks.length >= 1 && found.albums.length >= 1,
    "like: search gives songs and albums",
  );
  const s = await api.sarki(found.tracks[0].id);
  ok(
    s.bpm > 0 && s.yil > 1990,
    "like: a song's tempo and year (" + s.bpm + ", " + s.yil + ")",
  );
  const seed = await B.seedOf("t", found.tracks[0].id, api);
  ok(
    seed.genres.length && seed.aid === 1049,
    "like: the seed song with its album's genre",
  );
  const L = await B.likeThis(seed, api, { known: new Set(P.known) });
  const per = new Map();
  L.forEach((t) => per.set(t.a, (per.get(t.a) || 0) + 1));
  ok(L.length >= 20, "like: songs found " + L.length);
  ok(
    !L.some((t) => t.dz === seed.id),
    "like: the seed itself is not in the list",
  );
  ok(
    [...per].every(([a, n]) => n <= (a === seed.a ? 3 : 2)),
    "like: at most 3 from the artist, 2 from others",
  );
  ok(
    L.every((t) => t.neden),
    "like: every song says why",
  );
  // Near tempos come before far ones.
  const ranks = (f) => {
    const r = L.map((t, k) => [t, k]).filter(
      ([t]) => t.bpm && f(B.tempoNear(seed.bpm, t.bpm)),
    );
    return r.length ? r.reduce((a, [, k]) => a + k, 0) / r.length : NaN;
  };
  const rNear = ranks((x) => x > 0.5);
  const rFar = ranks((x) => x === 0);
  ok(
    !(rNear >= rFar),
    `like: near tempos rank higher (avg place ${rNear.toFixed(1)} vs ${rFar.toFixed(1)})`,
  );
  const LY = await B.likeThis(seed, api, {
    known: new Set(P.known),
    yalnizYeni: true,
  });
  ok(LY.length > 5 && LY.every((t) => t.yeni), "like: new artists only");
  const aseed = await B.seedOf("a", found.albums[0].id, api);
  ok(
    aseed.bpm > 0 &&
      aseed.skip.size === 6 &&
      aseed.top &&
      aseed.skip.has(aseed.top.id),
    "like: an album seeds by its songs' tempo",
  );
  const LA = await B.likeThis(aseed, api, {});
  ok(
    LA.length >= 20 && !LA.some((t) => aseed.skip.has(t.dz)),
    "like: the album's own songs are left out",
  );
}

if (process.argv.includes("--no-browser")) finish();
else {
  const { browser } = await import("./browser.js");
  await browser(root, ok, zipBuf, ytZip);
  finish();
}
