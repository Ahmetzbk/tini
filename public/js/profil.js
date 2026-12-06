// Turns listening events into a compact taste profile that is kept on the device.

import { norm } from "./parse.js";

const DAY = 86400000;
export const LISTEN_MS = 30000; // a play counts as a listen after 30 s

export function buildProfile({ events, library, playlists, kind }) {
  const A = new Map();
  const T = new Map();
  const hours = new Array(24).fill(0);
  const days = new Array(7).fill(0);
  const years = {};
  let totalMs = 0;
  let listens = 0;
  let skips = 0;
  const from = events.length ? events[0].t : Date.now();
  const to = events.length ? events[events.length - 1].t : Date.now();

  const art = (name) => {
    const k = norm(name);
    let a = A.get(k);
    if (!a) {
      a = {
        n: name,
        k,
        ms: 0,
        p: 0,
        s: 0,
        first: Infinity,
        last: 0,
        lib: 0,
        h: new Array(24).fill(0),
        tr: new Set(),
      };
      A.set(k, a);
    }
    return a;
  };

  for (const e of events) {
    const a = art(e.a);
    const tk = a.k + "|" + norm(e.s);
    let tr = T.get(tk);
    if (!tr) {
      tr = {
        a: e.a,
        s: e.s,
        k: tk,
        uri: e.uri,
        ms: 0,
        p: 0,
        sk: 0,
        first: e.t,
        last: 0,
      };
      T.set(tk, tr);
    }
    if (e.uri && !tr.uri) tr.uri = e.uri;
    const heard = e.ms >= LISTEN_MS && !e.sk;
    a.ms += e.ms;
    tr.ms += e.ms;
    totalMs += e.ms;
    if (heard) {
      a.p++;
      tr.p++;
      listens++;
      const d = new Date(e.t);
      const h = d.getHours();
      a.h[h]++;
      hours[h]++;
      days[(d.getDay() + 6) % 7]++;
      const y = d.getFullYear();
      years[y] = (years[y] || 0) + e.ms;
    } else {
      a.s++;
      tr.sk++;
      skips++;
    }
    a.tr.add(tk);
    if (e.t < a.first) a.first = e.t;
    if (e.t > a.last) a.last = e.t;
    if (e.t > tr.last) tr.last = e.t;
  }

  const saved = [...library];
  for (const pl of playlists || []) saved.push(...pl.items);
  for (const it of saved) {
    const a = art(it.a);
    a.lib++;
    const tk = a.k + "|" + norm(it.s);
    if (!T.has(tk))
      T.set(tk, {
        a: it.a,
        s: it.s,
        k: tk,
        uri: it.uri,
        ms: 0,
        p: 0,
        sk: 0,
        first: 0,
        last: 0,
        lib: 1,
      });
    else T.get(tk).lib = (T.get(tk).lib || 0) + 1;
  }

  const artists = [...A.values()].map((a) => {
    const tries = a.p + a.s;
    const rec = a.last
      ? 0.35 + 0.65 * Math.exp(-(to - a.last) / (240 * DAY))
      : 0.6;
    const skipRate = tries >= 5 ? a.s / tries : 0;
    const score =
      Math.log1p(a.ms / 60000) * rec + 1.5 * Math.log1p(a.lib) - 1.2 * skipRate;
    return {
      n: a.n,
      k: a.k,
      ms: a.ms,
      p: a.p,
      s: a.s,
      lib: a.lib,
      first: a.first === Infinity ? 0 : a.first,
      last: a.last,
      nt: a.tr.size,
      night: a.p
        ? (a.h[22] + a.h[23] + a.h[0] + a.h[1] + a.h[2] + a.h[3]) / a.p
        : 0,
      score: +score.toFixed(3),
    };
  });
  artists.sort((x, y) => y.score - x.score);

  const tracks = [...T.values()]
    .map((t) => ({
      a: t.a,
      s: t.s,
      k: t.k,
      uri: t.uri || "",
      p: t.p,
      ms: t.ms,
      sk: t.sk,
      lib: t.lib || 0,
      first: t.first,
      last: t.last,
    }))
    .sort((x, y) => y.p - x.p || y.lib - x.lib || y.ms - x.ms)
    .slice(0, 800);

  return {
    v: 1,
    made: Date.now(),
    kind,
    yillar: yearStats(events),
    from,
    to,
    totalMs,
    listens,
    skips,
    nEvents: events.length,
    nArtists: A.size,
    nTracks: T.size,
    hours,
    days,
    years,
    artists: artists.slice(0, 400),
    known: [...A.keys()],
    tracks,
  };
}

// A profile from a few artists picked by hand (no export yet).
export function pickProfile(picks) {
  const now = Date.now();
  return {
    v: 1,
    made: now,
    kind: "secim",
    from: now,
    to: now,
    totalMs: 0,
    listens: 0,
    skips: 0,
    nEvents: 0,
    nArtists: picks.length,
    nTracks: 0,
    hours: new Array(24).fill(0),
    days: new Array(7).fill(0),
    years: {},
    artists: picks.map((p, i) => ({
      n: p.name,
      k: norm(p.name),
      dz: p.id,
      ms: 0,
      p: 0,
      s: 0,
      lib: 0,
      first: 0,
      last: 0,
      nt: 0,
      night: 0,
      score: 3 - i * 0.01,
    })),
    known: picks.map((p) => norm(p.name)),
    tracks: [],
  };
}

// Songs loved once and not played for a long while.
export function forgotten(profile, n = 30) {
  const cut = profile.to - 150 * DAY;
  return profile.tracks
    .filter((t) => t.p >= 6 && t.last && t.last < cut && t.sk <= t.p)
    .sort((x, y) => y.p - x.p)
    .slice(0, n);
}

// ---------- year in review ----------
// Spotify's Wrapped counts roughly 1 January to mid November; we keep that window too, to compare.
export const WRAP_END = { m: 10, d: 15 }; // 15 November

const top = (map, n, by) => [...map.values()].sort(by).slice(0, n);
const byMs = (x, y) => y.ms - x.ms;
const byPlays = (x, y) => y.p - x.p || y.ms - x.ms;

// What Wrapped does not tell: the year's first song, the most replays in one day, the longest
// run of days, the most loyal artist, night share, the most skipped song, the busiest weekday.
function extras(s) {
  const days = [...s.D.keys()]
    .sort()
    .map(
      (d) =>
        Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) /
        86400000,
    );
  let best = { n: 0, from: 0, to: 0 };
  let run = 0;
  let start = 0;
  days.forEach((d, i) => {
    if (i && d === days[i - 1] + 1) run++;
    else ((run = 1), (start = d));
    if (run > best.n)
      best = { n: run, from: start * 86400000, to: d * 86400000 };
  });
  const replay = [...s.DT.values()].sort((a, b) => b.n - a.n)[0] || null;
  const loyal =
    [...s.AM.values()].sort((a, b) => b.m.size - a.m.size)[0] || null;
  const skipped = [...s.SK.values()].sort((a, b) => b.n - a.n)[0] || null;
  const topA = [...s.A.values()].sort(byMs)[0];
  return {
    ilk: s.first,
    tekrar: replay && replay.n >= 3 ? replay : null,
    seri: best.n >= 2 ? best : null,
    sadik: loyal ? { n: loyal.n, ay: loyal.m.size } : null,
    gece: s.p ? s.night / s.p : 0,
    atla: skipped && skipped.n >= 3 ? skipped : null,
    atlaOran: s.p + s.sk ? s.sk / (s.p + s.sk) : 0,
    gun: s.wd.indexOf(Math.max(...s.wd)),
    pay: topA && s.ms ? { n: topA.n, oran: topA.ms / s.ms } : null,
  };
}

export function yearStats(events) {
  const Y = new Map();
  const seen = new Set();
  let firstYear = Infinity;
  for (const e of events) {
    const d = new Date(e.t);
    const y = d.getFullYear();
    if (y < firstYear) firstYear = y;
    let s = Y.get(y);
    if (!s) {
      s = {
        ms: 0,
        p: 0,
        sk: 0,
        A: new Map(),
        T: new Map(),
        WA: new Map(),
        WT: new Map(),
        wms: 0,
        m: new Array(12).fill(0),
        h: new Array(24).fill(0),
        D: new Map(),
        N: new Map(),
        DT: new Map(), // day|track -> plays that day
        AM: new Map(), // artist -> months heard
        SK: new Map(), // track -> skips
        wd: new Array(7).fill(0),
        night: 0,
        first: null,
        from: e.t,
        to: e.t,
      };
      Y.set(y, s);
    }
    s.to = e.t;
    const k = norm(e.a);
    const tk = k + "|" + norm(e.s);
    if (!seen.has(k)) {
      seen.add(k);
      s.N.set(k, { n: e.a, ms: 0 });
    }
    const heard = e.ms >= LISTEN_MS && !e.sk;
    const inWrap =
      d.getMonth() < WRAP_END.m ||
      (d.getMonth() === WRAP_END.m && d.getDate() <= WRAP_END.d);
    s.ms += e.ms;
    s.m[d.getMonth()] += e.ms;
    const day = `${y}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    s.D.set(day, (s.D.get(day) || 0) + e.ms);
    if (s.N.has(k)) s.N.get(k).ms += e.ms;
    const add = (AM, TM) => {
      let a = AM.get(k);
      if (!a) AM.set(k, (a = { n: e.a, ms: 0, p: 0 }));
      a.ms += e.ms;
      let t = TM.get(tk);
      if (!t)
        TM.set(tk, (t = { a: e.a, s: e.s, uri: e.uri || "", ms: 0, p: 0 }));
      t.ms += e.ms;
      if (e.uri && !t.uri) t.uri = e.uri;
      if (heard) (a.p++, t.p++);
    };
    add(s.A, s.T);
    if (inWrap) {
      s.wms += e.ms;
      add(s.WA, s.WT);
    }
    if (heard) {
      s.p++;
      s.h[d.getHours()]++;
      s.wd[(d.getDay() + 6) % 7]++;
      if (d.getHours() < 5) s.night++;
      if (!s.first) s.first = { a: e.a, s: e.s, t: e.t };
      const dk = day + "|" + tk;
      const dt = s.DT.get(dk);
      if (dt) dt.n++;
      else s.DT.set(dk, { a: e.a, s: e.s, d: day, n: 1 });
      let am = s.AM.get(k);
      if (!am) s.AM.set(k, (am = { n: e.a, m: new Set() }));
      am.m.add(d.getMonth());
    } else {
      s.sk++;
      if (e.sk || e.ms < LISTEN_MS) {
        const x = s.SK.get(tk);
        if (x) x.n++;
        else s.SK.set(tk, { a: e.a, s: e.s, n: 1 });
      }
    }
  }
  const out = {};
  for (const [y, s] of Y) {
    const topDay = [...s.D].sort((a, b) => b[1] - a[1])[0];
    out[y] = {
      y,
      from: s.from,
      to: s.to,
      ms: s.ms,
      p: s.p,
      sk: s.sk,
      days: s.D.size,
      nArtists: s.A.size,
      nTracks: s.T.size,
      artists: top(s.A, 10, byMs),
      tracks: top(s.T, 10, byPlays),
      months: s.m,
      hours: s.h,
      topDay: topDay ? { d: topDay[0], ms: topDay[1] } : null,
      firstYear: y === firstYear,
      nNew: s.N.size,
      newTop: top(s.N, 5, byMs),
      ek: extras(s),
      wrap: {
        ms: s.wms,
        artists: top(s.WA, 5, byMs),
        tracks: top(s.WT, 5, byPlays),
      },
    };
  }
  return out;
}
