// Builds a Spotify-like export: extended history, account history, library, playlists.
import zlib from "node:zlib";

export function makeExport({ extended = true, account = true } = {}) {
  const artists = [
    ["Duman", 120],
    ["Mor ve Ötesi", 80],
    ["Sanatçı 050", 60],
    ["Sanatçı 120", 40],
    ["Sanatçı 200", 30],
    ["Sanatçı 300", 25],
    ["Sanatçı 010", 20],
    ["Sanatçı 077", 15],
    ["Yok Böyle Biri", 12],
    ["Sanatçı 333", 10],
    ["Sanatçı 150", 8],
    ["Sanatçı 251", 6],
  ];
  const start = Date.UTC(2023, 0, 1);
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ext = [];
  for (const [a, n] of artists) {
    for (let i = 0; i < n; i++) {
      const t =
        start +
        Math.floor(rnd() * 700) * 86400000 +
        Math.floor(rnd() * 86400000);
      const song = `${a} Şarkı ${1 + (i % 5)}`;
      const skipped = rnd() < 0.15;
      ext.push({
        ts: new Date(t).toISOString().replace(/\.\d+Z$/, "Z"),
        platform: "android",
        ms_played: skipped ? 4000 : 150000 + Math.floor(rnd() * 60000),
        conn_country: "TR",
        master_metadata_track_name: song,
        master_metadata_album_artist_name: a,
        master_metadata_album_album_name: a + " Albüm",
        spotify_track_uri:
          "spotify:track:" + Buffer.from(song).toString("hex").slice(0, 22),
        episode_name: null,
        reason_start: "trackdone",
        reason_end: skipped ? "fwdbtn" : "trackdone",
        shuffle: false,
        skipped: skipped ? true : null,
      });
    }
  }
  // Old favourite: played a lot in early 2023, never since.
  for (let i = 0; i < 12; i++)
    ext.push({
      ts: new Date(start + i * 86400000).toISOString().replace(/\.\d+Z$/, "Z"),
      ms_played: 200000,
      master_metadata_track_name: "Eski Aşk",
      master_metadata_album_artist_name: "Sanatçı 050",
      master_metadata_album_album_name: "Eski",
      spotify_track_uri: "spotify:track:eskiask0000000000000000",
      reason_end: "trackdone",
    });
  // A podcast row has no track name.
  ext.push({
    ts: "2024-01-01T10:00:00Z",
    ms_played: 900000,
    master_metadata_track_name: null,
    episode_name: "Bir bölüm",
  });
  ext.sort((a, b) => a.ts.localeCompare(b.ts));

  const files = {};
  if (extended) {
    files[
      "Spotify Extended Streaming History/Streaming_History_Audio_2023-2024_0.json"
    ] = JSON.stringify(ext.slice(0, 200));
    files[
      "Spotify Extended Streaming History/Streaming_History_Audio_2024_1.json"
    ] = JSON.stringify(ext.slice(200));
    files[
      "Spotify Extended Streaming History/Streaming_History_Video_2024.json"
    ] = "[]";
  }
  if (account) {
    files["Spotify Account Data/StreamingHistory_music_0.json"] =
      JSON.stringify([
        {
          endTime: "2024-12-30 21:05",
          artistName: "Sanatçı 010",
          trackName: "Yeni Yıl",
          msPlayed: 180000,
        },
        {
          endTime: "2024-12-31 01:10",
          artistName: "Duman",
          trackName: "Duman Şarkı 1",
          msPlayed: 2000,
        },
      ]);
    files["Spotify Account Data/StreamingHistory_podcast_0.json"] =
      JSON.stringify([
        {
          endTime: "2024-12-30 21:05",
          podcastName: "X",
          episodeName: "Y",
          msPlayed: 180000,
        },
      ]);
    files["Spotify Account Data/YourLibrary.json"] = JSON.stringify({
      tracks: [
        {
          artist: "Sanatçı 251",
          album: "A",
          track: "Kayıtlı Şarkı",
          uri: "spotify:track:kayitli000000000000000",
        },
        {
          artist: "Sanatçı 251",
          album: "A",
          track: "Kayıtlı Şarkı 2",
          uri: "spotify:track:kayitli000000000000001",
        },
      ],
      albums: [],
      shows: [],
      episodes: [],
      bannedTracks: [],
      artists: [],
    });
    files["Spotify Account Data/Playlist1.json"] = JSON.stringify({
      playlists: [
        {
          name: "Yol",
          lastModifiedDate: "2024-05-01",
          items: [
            {
              track: {
                trackName: "Duman Şarkı 2",
                artistName: "Duman",
                albumName: "D",
                trackUri: "spotify:track:dumansarki2000000000000",
              },
              episode: null,
            },
            { track: null, episode: { episodeName: "pod" } },
          ],
        },
      ],
    });
    files["Spotify Account Data/Userdata.json"] = JSON.stringify({
      username: "x",
    });
  }
  return files;
}

export function makeZip(files) {
  const locals = [];
  const centrals = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const comp = zlib.deflateRawSync(data);
    const nb = Buffer.from(name);
    const crc = zlib.crc32 ? zlib.crc32(data) : 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x800, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nb.length, 26);
    locals.push(lh, nb, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nb.length, 28);
    ch.writeUInt32LE(off, 42);
    centrals.push(ch, nb);
    off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

// A Google Takeout of YouTube / YouTube Music (folder names in Turkish, like a Turkish account).
export function makeTakeout({ html = false } = {}) {
  const artists = [
    ["Duman", 60],
    ["Sanatçı 050", 40],
    ["Sanatçı 120", 25],
    ["Sanatçı 200", 15],
    ["Sanatçı 300", 10],
  ];
  const start = Date.UTC(2025, 0, 1);
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rows = [];
  for (const [a, n] of artists)
    for (let i = 0; i < n; i++) {
      const t =
        start +
        Math.floor(rnd() * 600) * 86400000 +
        Math.floor(rnd() * 86400000);
      rows.push({
        t,
        a,
        song: `${a} Şarkı ${1 + (i % 4)}`,
        id:
          "v" +
          Buffer.from(a + i)
            .toString("hex")
            .slice(0, 10),
      });
    }
  rows.sort((x, y) => y.t - x.t); // Takeout lists newest first
  const json = rows.map((r) => ({
    header: "YouTube Music",
    title: "Watched " + r.song,
    titleUrl: "https://music.youtube.com/watch?v=" + r.id,
    subtitles: [
      { name: r.a + " - Topic", url: "https://www.youtube.com/channel/UCx" },
    ],
    time: new Date(r.t).toISOString(),
    products: ["YouTube"],
    activityControls: ["YouTube watch history"],
  }));
  // Plain YouTube: a vlog (not music, dropped) and a VEVO video (music, kept).
  json.push(
    {
      header: "YouTube",
      title: "Watched Bir vlog",
      titleUrl: "https://www.youtube.com/watch?v=vlog000001",
      subtitles: [{ name: "Gezgin Kanal" }],
      time: "2025-03-01T10:00:00.000Z",
    },
    {
      header: "YouTube",
      title: "Watched Sanatçı 077 - Klip",
      titleUrl: "https://www.youtube.com/watch?v=vevo000001",
      subtitles: [{ name: "Sanatçı 077VEVO" }],
      time: "2025-03-02T10:00:00.000Z",
    },
    {
      header: "YouTube Music",
      title: "Watched a video that has been removed",
      time: "2025-03-03T10:00:00.000Z",
    },
  );
  const files = {};
  const dir = "Takeout/YouTube ve YouTube Music/";
  if (!html) files[dir + "geçmiş/izleme geçmişi.json"] = JSON.stringify(json);
  else {
    const TR = [
      "Oca",
      "Şub",
      "Mar",
      "Nis",
      "May",
      "Haz",
      "Tem",
      "Ağu",
      "Eyl",
      "Eki",
      "Kas",
      "Ara",
    ];
    const cell = (r) => {
      const d = new Date(r.t + 3 * 3600000); // shown in GMT+03:00
      const when = `${d.getUTCDate()} ${TR[d.getUTCMonth()]} ${d.getUTCFullYear()} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}:${String(d.getUTCSeconds()).padStart(2, "0")} GMT+03:00`;
      return `<div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp"><div class="mdl-grid"><div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">YouTube Music<br></p></div><div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1"><a href="https://music.youtube.com/watch?v=${r.id}">${r.song.replace(/&/g, "&amp;")}</a> izlendi<br><a href="https://www.youtube.com/channel/UCx">${r.a} - Topic</a><br>${when}<br></div></div></div>`;
    };
    files[dir + "geçmiş/izleme geçmişi.html"] =
      `<html><body><div class="mdl-grid">${rows.map(cell).join("")}</div></body></html>`;
  }
  files[dir + "müzik (kitaplık ve yüklemeler)/music library songs.csv"] =
    'Video ID,Song Title,Album Title,Artist Names\nkit0000001,"Kayıtlı, Şarkı",Albüm,"Sanatçı 251, Konuk"\nkit0000002,İkinci,Albüm,Sanatçı 251\n';
  files["Takeout/archive_browser.html"] = "<html><body>Arşiv</body></html>";
  return files;
}
