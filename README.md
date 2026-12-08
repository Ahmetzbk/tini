# Tını — music recommendations from your own listening history

![Tını](docs/banner.png)

**Live:** https://muzik-oneri.ozbekahmet329.workers.dev · Turkish UI · works on phone and desktop

I built Tını for myself. Spotify's "Discover" kept playing me the same twenty artists, so I wanted
something that reads *my whole history* and points me at artists I have never played — and says why.

## What it does
- **Upload your history.** The ZIP from Spotify (*Account privacy → Download your data*) or from
  Google Takeout (YouTube Music). It is opened **in the browser and stays on the device**; only
  artist names go to the server, to find similar artists.
- **İlk defa dinle (first listen):** artists that are *never* in your history, close to the ones you
  love, with the reason ("close to: Duman, Mor ve Ötesi") and 30-second previews.
- **Like this one:** pick any song or album and get 30 songs like it — from the artist's radio and
  related artists, ranked by genre, tempo (half and double time count), year and loudness, with the
  reason on each. Works without uploading anything.
- **Moods and genres:** Energetic, Calm, Melancholic, Focus, Party, Night — at least 60 % of each
  list is new to you. *Night* leans on the artists you actually play after 22:00.
- **The week's discovery:** 20 songs from 20 new artists, the same all week, new every Monday.
- **Forgotten favourites:** songs you played a lot and have not opened for months.
- **Year in review:** story slides, a 1080×1920 share card, and a side-by-side comparison with the
  window Spotify Wrapped / YouTube Music Recap counts (roughly 1 Jan – 15 Nov).
- **Share it as Instagram stories:** pick from up to 13 story cards — seven of them show what
  Wrapped does not (the year's first song, most replays in one day, the longest run of days, the most
  loyal artist, listening hours, the busiest month and day, the most skipped song) — and share them
  all at once, or download them as a ZIP.
- **Likes teach it:** ♥ adds an artist's neighbours to your picks, ⊘ removes an artist for good.
- **Take lists out:** every song opens in Spotify or YouTube Music; whole lists copy as text for
  TuneMyMusic / Soundiiz.
- No export yet? Pick three artists you like and start.

| | | |
|---|---|---|
| ![](docs/screens/2-bugun.png) | ![](docs/screens/3-ilk-defa.png) | ![](docs/screens/4-ruh-hali.png) |
| ![](docs/screens/1-giris.png) | ![](docs/screens/5-yil-sanatci.png) | ![](docs/screens/6-yil-kart.png) |

## How it works
```
your ZIP ──► browser: unzip, parse, taste profile (kept in localStorage)
                │  artist names
                ▼
     Cloudflare Worker (cached proxy) ──► Deezer: related artists, top tracks, genres, previews
     browser ──────────────────────────► MusicBrainz: tags for moods (1 request/s, its rule)
                ▼
     engine: seeds (play time × recency + saved − skips) → neighbourhood → new artists,
             mood/genre scoring, stable seeded lists, likes/dislikes
```
- **Why not the Spotify API?** Its developer terms forbid feeding Spotify data into recommendation /
  ML models, and new apps are capped at a handful of users. Your own data export has no such limits.
- YouTube keeps no play length, so for YouTube Music the minutes are estimates and there is no skip rate.

## Built with
Plain JavaScript and Canvas, no framework, no build step · a Cloudflare Worker for the API proxy ·
a hand-written ZIP reader on `DecompressionStream` · headless-Chrome tests.

I built it together with **Claude Code** (Anthropic's AI coding tool): the idea, the product
decisions and the checking are mine; a lot of the code was written by the AI under my direction.

## Run it
```bash
node tools/dev-server.js          # http://localhost:8792 with mock music data
LIVE=1 node tools/dev-server.js   # real Deezer / MusicBrainz
npm i -D puppeteer-core && node test/run.js   # unit + end-to-end tests (Chrome or Edge on Windows)
npx wrangler deploy               # Cloudflare
```

## Credits
Artist, track, genre data and previews from [Deezer](https://www.deezer.com); mood tags from
[MusicBrainz](https://musicbrainz.org) (CC0). Tını is not affiliated with or endorsed by Spotify,
YouTube or Deezer.

---

**Türkçe özet:** Tını, kendi Spotify ya da YouTube Music geçmişinden hiç dinlemediğin sanatçıları,
ruh hâline göre listeleri, haftanın keşfini, unuttuğun favorileri ve Wrapped'tan önce yıl özetini
çıkaran, kendim için yaptığım bir uygulama. Verin cihazında kalır.
