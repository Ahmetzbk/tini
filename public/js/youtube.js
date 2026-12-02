// Reads a Google Takeout export of YouTube / YouTube Music into listening events.
// History: watch-history.json (or .html, the default format; the file name follows the account's
// language, e.g. "izleme geçmişi"), entries like
//   {header: "YouTube Music", title: "Watched <song>", titleUrl: "https://music.youtube.com/watch?v=ID",
//    subtitles: [{name: "<artist> - Topic", url}], time: "2024-12-01T19:00:00.000Z"}
// Library: "music library songs.csv" (Song Title, Album Title, Artist Names, ...).
// YouTube keeps no play length, so every play counts as one listen of an average song.

export const YT_MS = 210000; // an average song, 3.5 minutes

const isMusicUrl = (u) => /music\.youtube\.com\//.test(u || "");
const videoId = (u) => (/[?&]v=([\w-]{6,})/.exec(u || "") || [])[1] || "";

export function cleanArtist(name) {
  let a = String(name || "").trim();
  if (!a) return "";
  a = a.replace(/\s+-\s+Topic$/i, "").replace(/\s+-\s+Konu$/i, "");
  if (/VEVO$/.test(a) && a.length > 4) a = a.slice(0, -4);
  return a.trim();
}
const musicChannel = (name) =>
  /\s-\s(Topic|Konu)$/i.test(name || "") || /VEVO$/.test(name || "");

// Titles carry a localised "Watched ..." around the song name. Whatever word sits at the same
// end of nearly every title is that label; strip it, up to three words at each end.
export function stripLabels(titles) {
  const n = titles.length;
  if (n < 5) return titles.map((t) => t.replace(/^Watched\s+/, ""));
  let out = titles.map((t) => t.trim());
  for (const side of ["start", "end"]) {
    for (let k = 0; k < 3; k++) {
      const counts = new Map();
      let multi = 0;
      for (const t of out) {
        const w = t.split(/\s+/);
        if (w.length < 2) continue;
        multi++;
        const word = side === "start" ? w[0] : w[w.length - 1];
        counts.set(word, (counts.get(word) || 0) + 1);
      }
      const [word, c] = [...counts].sort((a, b) => b[1] - a[1])[0] || [];
      if (!word || c < multi * 0.9) break;
      out = out.map((t) => {
        const w = t.split(/\s+/);
        if (w.length < 2) return t;
        if (side === "start" && w[0] === word) return w.slice(1).join(" ");
        if (side === "end" && w[w.length - 1] === word)
          return w.slice(0, -1).join(" ");
        return t;
      });
    }
  }
  return out.map((t) => t.replace(/^[:\-–\s]+|[:\-–\s]+$/g, ""));
}

// ---------- JSON ----------
function fromJson(list) {
  const rows = [];
  for (const r of list) {
    if (!r || !r.time || !r.titleUrl) continue;
    const sub = (r.subtitles || [])[0];
    const ch = sub && sub.name;
    const music = r.header === "YouTube Music" || isMusicUrl(r.titleUrl);
    if (!ch || !(music || musicChannel(ch))) continue;
    rows.push({
      t: Date.parse(r.time),
      title: r.title || "",
      a: cleanArtist(ch),
      id: videoId(r.titleUrl),
    });
  }
  return rows;
}

// ---------- HTML ----------
const MON = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
  oca: 0,
  şub: 1,
  sub: 1,
  nis: 3,
  haz: 5,
  tem: 6,
  ağu: 7,
  agu: 7,
  eyl: 8,
  eki: 9,
  kas: 10,
  ara: 11,
};
export function parseTakeoutDate(s) {
  const txt = String(s).replace(/ | /g, " ").trim();
  const tz = /(?:GMT|UTC)([+-])(\d{1,2}):?(\d{2})?/.exec(txt);
  const off = tz ? (tz[1] === "-" ? -1 : 1) * (+tz[2] * 60 + +(tz[3] || 0)) : 0;
  let m =
    /([A-Za-zÇĞİÖŞÜçğıöşü]{3,})\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(
      txt,
    );
  let day, mon, year, h, mi, se, ap;
  if (m) [, mon, day, year, h, mi, se, ap] = m;
  else {
    m =
      /(\d{1,2})\.?\s+([A-Za-zÇĞİÖŞÜçğıöşü]{3,})\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(
        txt,
      );
    if (!m) return NaN;
    [, day, mon, year, h, mi, se, ap] = m;
  }
  const mo = MON[mon.toLocaleLowerCase("tr").slice(0, 3)];
  if (mo == null) return NaN;
  let hour = +h;
  if (ap) hour = (hour % 12) + (/pm/i.test(ap) ? 12 : 0);
  return Date.UTC(+year, mo, +day, hour, +mi, +(se || 0)) - off * 60000;
}
const unhtml = (s) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
function fromHtml(html) {
  const rows = [];
  const cells = html.split(/class="outer-cell/).slice(1);
  for (const c of cells) {
    const head = (/mdl-typography--title">([^<]*)/.exec(c) || [])[1] || "";
    const body = (/content-cell[^>]*>([\s\S]*?)<\/div>/.exec(c) || [])[1] || "";
    const links = [...body.matchAll(/<a href="([^"]+)">([\s\S]*?)<\/a>/g)];
    if (links.length < 2) continue;
    const [vid, ch] = links;
    const chName = unhtml(ch[2]);
    const music = /YouTube Music/.test(head) || isMusicUrl(vid[1]);
    if (!(music || musicChannel(chName))) continue;
    const parts = body.split(/<br\s*\/?>/);
    const when = unhtml(
      parts[parts.length - 1] || parts[parts.length - 2] || "",
    );
    const t = parseTakeoutDate(when || unhtml(parts[parts.length - 2] || ""));
    // The song title is the first link's text; a label may sit before it.
    rows.push({
      t,
      title: unhtml(vid[2]),
      a: cleanArtist(chName),
      id: videoId(vid[1]),
      plain: true,
    });
  }
  return rows;
}

// ---------- CSV ----------
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') ((cell += '"'), i++);
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") (row.push(cell), (cell = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  const head = (rows.shift() || []).map((h) => h.replace(/^﻿/, "").trim());
  return rows
    .filter((r) => r.some((x) => x))
    .map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ""])));
}

// ---------- all ----------
export function readTakeout(files) {
  let rows = [];
  const library = [];
  for (const [name, text] of Object.entries(files)) {
    if (/\.json$/i.test(name)) {
      let d;
      try {
        d = JSON.parse(text.replace(/^﻿/, ""));
      } catch {
        continue;
      }
      if (
        Array.isArray(d) &&
        d.length &&
        d[0] &&
        "time" in d[0] &&
        ("titleUrl" in d[0] || "header" in d[0])
      ) {
        const part = fromJson(d);
        const labelled = stripLabels(part.map((r) => r.title));
        part.forEach((r, i) => (r.title = labelled[i]));
        rows = rows.concat(part);
      }
    } else if (
      /\.html?$/i.test(name) &&
      /outer-cell/.test(text.slice(0, 200000))
    ) {
      rows = rows.concat(fromHtml(text));
    } else if (/\.csv$/i.test(name)) {
      const list = parseCsv(text);
      const k = list[0] && Object.keys(list[0]);
      if (!k) continue;
      const song = k.find(
        (h) => /song|şarkı|title|başlık/i.test(h) && !/album|albüm/i.test(h),
      );
      const art = k.find((h) => /artist|sanatçı/i.test(h));
      if (!song || !art) continue;
      const vid = k.find((h) => /video/i.test(h));
      for (const r of list)
        if (r[song] && r[art])
          library.push({
            a: cleanArtist(r[art].split(/,\s*/)[0]),
            s: r[song],
            uri: vid && r[vid] ? "yt:" + r[vid] : "",
          });
    }
  }
  const events = rows
    .filter((r) => r.a && r.title && Number.isFinite(r.t))
    .map((r) => ({
      t: r.t,
      a: r.a,
      s: r.title,
      al: "",
      ms: YT_MS,
      uri: r.id ? "yt:" + r.id : "",
      sk: false,
    }))
    .sort((x, y) => x.t - y.t);
  return { events, library, playlists: [], kind: "youtube" };
}
