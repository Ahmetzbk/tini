// "Like this one": songs similar to a song or an album the listener picks.
// Candidates: the seed artist's Deezer radio (Deezer's own mix of that artist and similar ones)
// and the top songs of the related artists. Score: the candidate's place in those lists, the same
// genre, a close tempo (half and double time count as close), a close year, a close loudness.
// At most 3 songs from the seed's own artist and 2 from any other.

import { norm } from "./parse.js";

const median = (xs) => {
  const v = xs.filter((x) => x > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 0;
};
export function tempoNear(a, b) {
  if (!(a > 0 && b > 0)) return null;
  const d = Math.min(Math.abs(a - b), Math.abs(a * 2 - b), Math.abs(a - b * 2));
  return Math.max(0, 1 - d / 25);
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]).catch(() => null);
      }
    }),
  );
  return out;
}

export async function seedOf(kind, id, api) {
  if (kind === "a") {
    const al = await api.albumx(id);
    if (!al || !al.id) throw new Error("Albüm bulunamadı.");
    const ts = await pool(al.tracks.slice(0, 6), 6, (tid) => api.sarki(tid));
    return {
      kind,
      id: al.id,
      t: al.t,
      a: al.a,
      aid: al.aid,
      img: al.img,
      yil: al.yil,
      genres: al.genres,
      bpm: median(ts.map((t) => t && t.bpm)),
      gain: median(ts.map((t) => t && t.gain && -t.gain)) * -1 || null,
      skip: new Set(al.tracks),
      // The album's best-known song opens the playlist.
      top:
        ts
          .filter((t) => t && t.id)
          .sort((x, y) => (y.rank || 0) - (x.rank || 0))[0] || null,
    };
  }
  const s = await api.sarki(id);
  if (!s || !s.id) throw new Error("Şarkı bulunamadı.");
  const al = s.alid ? await api.albumx(s.alid).catch(() => null) : null;
  return {
    kind,
    id: s.id,
    t: s.t,
    a: s.a,
    aid: s.aid,
    img: s.img,
    yil: s.yil || (al && al.yil),
    genres: (al && al.genres) || [],
    bpm: s.bpm,
    dur: s.dur || 0,
    gain: s.gain,
    skip: new Set([s.id]),
  };
}

export async function likeThis(
  seed,
  api,
  {
    known = new Set(),
    sevme = {},
    yalnizYeni = false,
    n = 30,
    onStep = () => {},
  } = {},
) {
  onStep("Benzer sanatçılar ve radyo", 0.15);
  const [radio, rel] = await Promise.all([
    api.radyo(seed.aid).catch(() => ({ data: [] })),
    api.benzer(seed.aid).catch(() => ({ data: [] })),
  ]);
  const seedK = norm(seed.a);
  const C = new Map();
  const add = (t, w, src) => {
    if (!t || !t.id || seed.skip.has(t.id) || sevme[t.aid]) return;
    const c = C.get(t.id);
    if (c) {
      c.base = Math.max(c.base, w);
      c.src.add(src);
      return;
    }
    C.set(t.id, { ...t, base: w, src: new Set([src]) });
  };
  (radio.data || []).forEach((t, i) => add(t, 1 - i / 50, "radyo"));
  const relTop = (rel.data || []).slice(0, 15);
  onStep("Benzer sanatçıların şarkıları", 0.3);
  const karts = await pool(relTop, 6, (a) => api.kart(a.id));
  const genresOf = new Map();
  relTop.forEach((a, j) => {
    const k = karts[j];
    if (!k || !Array.isArray(k.tracks)) return; // an artist Deezer could not give
    genresOf.set(a.id, k.genres || []);
    k.tracks
      .slice(0, 3)
      .forEach((t, i) =>
        add(
          { ...t, a: a.name, aid: a.id },
          0.85 * (1 - j / 20) * (1 - i * 0.15),
          "benzer",
        ),
      );
  });
  // Genres for radio artists we have not seen yet (a few).
  const missing = [...new Set([...C.values()].map((c) => c.aid))]
    .filter((a) => !genresOf.has(a))
    .slice(0, 8);
  const mk = await pool(missing, 6, (a) => api.kart(a));
  missing.forEach((a, i) => mk[i] && genresOf.set(a, mk[i].genres || []));

  // Tempo and year for the strongest candidates.
  let list = [...C.values()].sort((a, b) => b.base - a.base).slice(0, 32);
  onStep("Tempolar ölçülüyor", 0.55);
  let done = 0;
  const det = await pool(list, 6, async (c) => {
    const d = await api.sarki(c.id);
    onStep("Tempolar ölçülüyor", 0.55 + (0.4 * ++done) / list.length);
    return d;
  });
  const seedG = new Set((seed.genres || []).map((g) => g.id));
  list = list.map((c, i) => {
    const d = det[i] || {};
    const why = [];
    let s = c.base;
    const g = (genresOf.get(c.aid) || []).find((x) => seedG.has(x.id));
    if (g) {
      s += 0.35;
      why.push([0.35, "Aynı tür: " + g.name]);
    }
    const tn = tempoNear(seed.bpm, d.bpm);
    if (tn !== null) {
      // Tempo is much of what "like this" feels like: far tempos lose a little.
      s += tn > 0 ? 0.8 * tn : -0.25;
      if (tn > 0.6)
        why.push([0.8 * tn, `Tempo yakın: ${Math.round(d.bpm)} BPM`]);
    }
    if (seed.yil && d.yil) {
      const e = Math.max(0, 1 - Math.abs(seed.yil - d.yil) / 15);
      s += 0.2 * e;
      if (e > 0.7) why.push([0.2 * e, `Aynı dönem: ${d.yil}`]);
    }
    if (seed.gain != null && d.gain != null)
      s += 0.1 * Math.max(0, 1 - Math.abs(seed.gain - d.gain) / 6);
    const same = norm(c.a) === seedK;
    if (same) s *= 0.8;
    if (c.src.has("benzer") && !same) why.push([0.3, "Benzer sanatçı"]);
    if (same) why.push([1, "Aynı sanatçı"]);
    if (!why.length) why.push([0, `${seed.a} radyosundan`]);
    return {
      key: "dz" + c.id,
      t: c.t,
      a: c.a,
      aid: c.aid,
      img: c.img,
      dz: c.id,
      uri: "",
      sp: "",
      // "New" only means something when we know the listener's history.
      yeni: known.size > 0 && !same && !known.has(norm(c.a)),
      same,
      bpm: d.bpm || 0,
      dur: c.dur || d.dur || 0,
      neden: why
        .sort((x, y) => y[0] - x[0])
        .slice(0, 2)
        .map((x) => x[1])
        .join(" · "),
      score: s,
    };
  });
  list.sort((a, b) => b.score - a.score);
  const per = new Map();
  const out = [];
  for (const t of list) {
    if (yalnizYeni && !t.yeni) continue;
    const k = norm(t.a);
    const u = per.get(k) || 0;
    if (u >= (t.same ? 3 : 2)) continue;
    per.set(k, u + 1);
    out.push(t);
    if (out.length >= n) break;
  }
  // Keep one artist from playing twice in a row where we can.
  for (let i = 1; i < out.length; i++)
    if (out[i].a === out[i - 1].a) {
      const j = out.findIndex((x, k) => k > i && x.a !== out[i].a);
      if (j > 0) [out[i], out[j]] = [out[j], out[i]];
    }
  onStep("Hazır", 1);
  return out;
}
