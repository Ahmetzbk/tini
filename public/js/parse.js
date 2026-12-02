import { readTakeout } from "./youtube.js";

// Reads the files of a Spotify data export (and, through youtube.js, a Google Takeout) into plain listening events.
// Two kinds of export exist:
//  - Account data: StreamingHistory_music_N.json [{endTime, artistName, trackName, msPlayed}],
//    YourLibrary.json {tracks:[{artist, album, track, uri}]}, PlaylistN.json {playlists:[...]}
//  - Extended streaming history: Streaming_History_Audio_*.json
//    [{ts, ms_played, master_metadata_track_name, master_metadata_album_artist_name,
//      spotify_track_uri, skipped, reason_end, ...}]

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

function parseJson(name, text) {
  try {
    return JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    throw new Error(`${name.split("/").pop()} okunamadı (bozuk JSON).`);
  }
}

const accountTime = (s) => {
  // "2024-03-01 21:05" in UTC
  const t = Date.parse(String(s).replace(" ", "T") + ":00Z");
  return Number.isFinite(t) ? t : Date.parse(s);
};

export function readExport(files) {
  const ext = [];
  const acc = [];
  const library = [];
  const playlists = [];
  const names = Object.keys(files);
  for (const name of names) {
    const base = name.split("/").pop();
    if (!/\.json$/i.test(base)) continue;
    if (
      /podcast|video|episode|audiobook|Wrapped|Inferences|Identifiers|Payments|Userdata|Follow|SearchQueries|Marquee|Identity|Read ?Me/i.test(
        base,
      )
    )
      continue;
    const d = parseJson(name, files[name]);
    if (Array.isArray(d) && d.length && "ms_played" in d[0]) {
      for (const r of d) {
        const a = r.master_metadata_album_artist_name;
        const t = r.master_metadata_track_name;
        if (!a || !t) continue;
        ext.push({
          t: Date.parse(r.ts),
          a,
          s: t,
          al: r.master_metadata_album_album_name || "",
          ms: r.ms_played || 0,
          uri: r.spotify_track_uri || "",
          sk: r.skipped === true || r.reason_end === "fwdbtn",
        });
      }
    } else if (Array.isArray(d) && d.length && "msPlayed" in d[0]) {
      for (const r of d) {
        if (!r.artistName || !r.trackName) continue;
        if (r.artistName === "Unknown Artist") continue;
        acc.push({
          t: accountTime(r.endTime),
          a: r.artistName,
          s: r.trackName,
          al: "",
          ms: r.msPlayed || 0,
          uri: "",
          sk: false,
        });
      }
    } else if (d && Array.isArray(d.tracks) && /library/i.test(base)) {
      for (const r of d.tracks)
        if (r.artist && r.track)
          library.push({ a: r.artist, s: r.track, uri: r.uri || "" });
    } else if (d && Array.isArray(d.playlists)) {
      for (const pl of d.playlists) {
        const items = [];
        for (const it of pl.items || []) {
          const tr = it && it.track;
          if (tr && tr.artistName && tr.trackName)
            items.push({
              a: tr.artistName,
              s: tr.trackName,
              uri: tr.trackUri || "",
            });
        }
        if (items.length) playlists.push({ name: pl.name || "Liste", items });
      }
    }
  }
  // The extended history is the full record; the account history is the last year only.
  let events = ext;
  if (ext.length && acc.length) {
    const lastExt = ext.reduce((m, e) => (e.t > m ? e.t : m), 0);
    events = ext.concat(acc.filter((e) => e.t > lastExt));
  } else if (!ext.length) events = acc;
  events = events.filter((e) => Number.isFinite(e.t)).sort((x, y) => x.t - y.t);
  const yt = readTakeout(files);
  const spotify = events.length || library.length || playlists.length;
  if (!spotify) return yt;
  if (yt.events.length || yt.library.length) {
    events = events.concat(yt.events).sort((x, y) => x.t - y.t);
    library.push(...yt.library);
  }
  return {
    events,
    library,
    playlists,
    kind: ext.length ? "genis" : acc.length ? "hesap" : "kitaplik",
    yt: yt.events.length > 0,
  };
}
