// Tını - the app: routes, views, the preview player.

import { unzip } from "./zip.js";
import { readExport } from "./parse.js";
import { buildProfile, pickProfile, forgotten } from "./profil.js";
import { api, etiketIste, clearCache, onizleme } from "./api.js";
import * as M from "./motor.js";
import { yearView, yearsOf } from "./yilozet.js";
import { shareView } from "./paylas.js";
import { seedOf, likeThis } from "./benzer.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const view = $("#view");
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = new Intl.NumberFormat("tr-TR");
const compact = new Intl.NumberFormat("tr-TR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const PKEY = "tini-profil-v1";
const TKEY = "tini-tercih-v1";

// ---------- storage ----------
function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}
function store(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}
let profile = load(PKEY, null);
let prefs = load(TKEY, { sev: {}, sevme: {}, sarki: {}, salt: {} });
prefs.sev ||= {};
prefs.sevme ||= {};
prefs.sarki ||= {};
prefs.salt ||= {};
const savePrefs = () => store(TKEY, prefs);

let G = null;
let building = null;

// ---------- icons ----------
const I = {
  heart:
    '<svg viewBox="0 0 24 24"><path d="M12 21l-1.5-1.3C5 15 2 12.2 2 8.6 2 5.6 4.4 3.3 7.3 3.3c1.7 0 3.4.8 4.7 2.1 1.3-1.3 3-2.1 4.7-2.1 2.9 0 5.3 2.3 5.3 5.3 0 3.6-3 6.4-8.5 11.1z"/></svg>',
  heartO:
    '<svg viewBox="0 0 24 24"><path d="M16.7 3.3c-1.7 0-3.4.8-4.7 2.1-1.3-1.3-3-2.1-4.7-2.1C4.4 3.3 2 5.6 2 8.6c0 3.6 3 6.4 8.5 11.1L12 21l1.5-1.3C19 15 22 12.2 22 8.6c0-3-2.4-5.3-5.3-5.3zm-4.6 14.9l-.1.1-.1-.1C7.1 14 4 11.2 4 8.6c0-1.9 1.4-3.3 3.3-3.3 1.4 0 2.8.9 3.3 2.2h2.8c.5-1.3 1.9-2.2 3.3-2.2 1.9 0 3.3 1.4 3.3 3.3 0 2.6-3.1 5.4-7.9 9.6z"/></svg>',
  no: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 2a8 8 0 016.3 12.9L7.1 5.7A8 8 0 0112 4zM4 12c0-1.8.6-3.5 1.7-4.9l11.2 11.2A8 8 0 014 12z"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14zM5 5h5v2H5v12h12v-5h2v7H3V5z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 00-2 2v14h2V3h12zm3 4H8a2 2 0 00-2 2v14a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2zm0 16H8V7h11z"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M5 20h14v-2H5zM19 9h-4V3H9v6H5l7 7z"/></svg>',
  again:
    '<svg viewBox="0 0 24 24"><path d="M17.7 6.3A8 8 0 104 12h2a6 6 0 111.8 4.2L10 14H4v6l2.4-2.4A8 8 0 1017.7 6.3z" transform="scale(-1,1) translate(-24,0)"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M12 1a5 5 0 00-5 5v4H5v12h14V10h-2V6a5 5 0 00-5-5zm-3 5a3 3 0 016 0v4H9z"/></svg>',
};

// ---------- toast ----------
let toastT = 0;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("on"), 2600);
}

// ---------- graph ----------
function loadingView(text, frac) {
  if (!$(".loading", view))
    view.innerHTML = `<div class="loading"><div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <h2 class="ld-t"></h2><div class="prog"><i></i></div><p class="small ld-s">Bir kez hazırlanır, sonra anında açılır.</p></div>`;
  $(".ld-t", view).textContent = text;
  $(".prog i", view).style.width = Math.round((frac || 0) * 100) + "%";
}

async function graph({ quiet = false } = {}) {
  if (G && !quiet) return G;
  if (building) return building;
  building = (async () => {
    const t0 = performance.now();
    const steps = {
      "Sanatçıların eşleniyor": [0, 0.3],
      "Benzer sanatçılar toplanıyor": [0.3, 0.6],
    };
    const step = (s, f) => {
      if (quiet) return;
      const [a, b] = steps[s] || [0, 1];
      loadingView(s, a + (b - a) * f);
    };
    const g = await M.buildGraph(profile, prefs, api, step);
    // Tags for the moods come slowly (MusicBrainz asks for one request a second): start now.
    const fresh = M.rankNew(g, prefs);
    etiketIste([
      ...g.seeds.map((s) => s.n),
      ...fresh.slice(0, 90).map((c) => c.name),
    ]);
    // Only what the home page shows is waited for; the rest arrives behind it.
    const first = fresh.slice(0, M.WEEK_POOL).map((c) => c.id);
    let n = 0;
    if (!quiet) loadingView("Şarkılar geliyor", 0.6);
    await Promise.all(
      first.map((id) =>
        M.ensureKart(g, [id], api).then(
          () =>
            !quiet &&
            loadingView("Şarkılar geliyor", 0.6 + (0.4 * ++n) / first.length),
        ),
      ),
    );
    g.ready = M.ensureKart(
      g,
      [
        ...g.seeds.map((s) => s.id),
        ...fresh.slice(M.WEEK_POOL, 60).map((c) => c.id),
      ],
      api,
    );
    G = g;
    window.__tiniMs = Math.round(performance.now() - t0);
    return g;
  })().finally(() => (building = null));
  return building;
}
const tagsOf = (n) => api.etiketVar(n);

let rebuildT = 0;
function rebuildSoon() {
  clearTimeout(rebuildT);
  rebuildT = setTimeout(() => graph({ quiet: true }).catch(() => {}), 1500);
}

// ---------- tracks ----------
// The listener's service: links and words follow it.
const svc = () =>
  profile && profile.kind === "youtube"
    ? {
        ad: "YouTube Music",
        de: "YouTube Music'te",
        e: "YouTube Music'e",
        i: "YouTube Music'i",
        ara: (q) =>
          "https://music.youtube.com/search?q=" + encodeURIComponent(q),
      }
    : {
        ad: "Spotify",
        de: "Spotify'da",
        e: "Spotify'a",
        i: "Spotify'ı",
        ara: (q) => "https://open.spotify.com/search/" + encodeURIComponent(q),
      };
const spLink = (t) =>
  t.uri && t.uri.startsWith("yt:")
    ? "https://music.youtube.com/watch?v=" + t.uri.slice(3)
    : t.sp || svc().ara(`${t.a} ${t.t}`);
let shown = []; // the tracks on screen, the player's queue

function trackRow(t, i) {
  const liked = !!prefs.sarki[t.key];
  return `<li class="tr" data-i="${i}" data-aid="${t.aid || ""}">
    <button class="cover" data-play="${i}" aria-label="${esc(t.t)} çal">${t.img ? `<img src="${esc(t.img)}" alt="" loading="lazy" />` : ""}</button>
    <div class="tr-txt">
      <span class="tr-t">${t.yeni ? '<span class="new">YENİ</span>' : ""}${esc(t.t)}</span>
      <span class="tr-a">${esc(t.a)}</span>
      ${t.neden ? `<span class="tr-w">${esc(t.neden)}</span>` : ""}
    </div>
    <div class="acts">
      <button class="ib${liked ? " liked" : ""}" data-like="${i}" aria-label="Beğen" aria-pressed="${liked}">${liked ? I.heart : I.heartO}</button>
      ${t.aid && t.yeni ? `<button class="ib no" data-no="${i}" aria-label="Bu sanatçıyı önerme">${I.no}</button>` : ""}
      <a class="ib" href="${esc(spLink(t))}" target="_blank" rel="noopener" aria-label="${svc().de} aç">${I.out}</a>
    </div>
  </li>`;
}

function listActions(key, canRefresh) {
  return `<div class="row-btns">
    <button class="btn pri" data-act="all">${I.play} Hepsini dinle</button>
    ${canRefresh ? `<button class="btn" data-act="again">${I.again} Yenile</button>` : ""}
    <button class="btn" data-act="copy">${I.copy} Kopyala</button>
    <button class="btn" data-act="txt">${I.down} İndir</button>
  </div>
  <details class="how"><summary>${svc().e} liste olarak nasıl aktarılır?</summary>
    <ol><li><b>Kopyala</b>'ya bas (her satır "Sanatçı - Şarkı").</li>
    <li>TuneMyMusic ya da Soundiiz'de "metin/dosyadan" kaynağını seç, yapıştır.</li>
    <li>Hedef olarak ${svc().i} seç; liste hesabında oluşur.</li></ol>
    <p class="small">Tek şarkı için satırdaki ↗ düğmesi şarkıyı ${svc().de} açar.</p></details>`;
}

function listView({
  tag,
  title,
  sub,
  color,
  tracks,
  key,
  canRefresh,
  note,
  empty,
}) {
  shown = tracks;
  view.innerHTML = `<section class="lhead" style="${color ? `--c:${color}` : ""}">
      <span class="tag">${esc(tag)}</span>
      <h1>${esc(title)}</h1>
      ${sub ? `<p class="sub">${sub}</p>` : ""}
      ${tracks.length ? listActions(key, canRefresh) : ""}
      ${note || ""}
    </section>
    ${tracks.length ? `<ol class="tracks">${tracks.map(trackRow).join("")}</ol>` : `<div class="empty">${empty || "Burada henüz şarkı yok."}</div>`}`;
  bindTracks(view, { key, title });
  markPlaying();
}

function bindTracks(root, { key, title } = {}) {
  root.onclick = async (e) => {
    const b = e.target.closest(
      "[data-play],[data-like],[data-no],[data-act],[data-alike],[data-ano]",
    );
    if (!b) return;
    if (b.dataset.play != null) {
      const i = +b.dataset.play;
      if (player.list === shown && player.i === i && !audio.paused)
        audio.pause();
      else if (player.list === shown && player.i === i && audio.src)
        audio.play();
      else playList(shown, i);
    } else if (b.dataset.like != null) {
      const t = shown[+b.dataset.like];
      toggleLike(t);
      const on = !!prefs.sarki[t.key];
      $$(`[data-like]`, root)
        .filter((x) => shown[+x.dataset.like].key === t.key)
        .forEach((x) => {
          x.classList.toggle("liked", on);
          x.innerHTML = on ? I.heart : I.heartO;
          x.setAttribute("aria-pressed", on);
        });
    } else if (b.dataset.no != null) {
      const t = shown[+b.dataset.no];
      dislike(t.aid, t.a);
      $$(`[data-aid="${t.aid}"]`, root).forEach((el) => el.remove());
    } else if (b.dataset.alike != null) {
      const c = G.cands.get(+b.dataset.alike);
      if (!c) return;
      const on = !prefs.sev[c.id];
      if (on) prefs.sev[c.id] = { n: c.name, img: c.img, t: Date.now() };
      else delete prefs.sev[c.id];
      savePrefs();
      b.classList.toggle("liked", on);
      b.innerHTML = on ? I.heart : I.heartO;
      toast(
        on
          ? `${c.name} beğenildi; benzerleri önerilere katılacak.`
          : "Beğeni kaldırıldı.",
      );
      rebuildSoon();
    } else if (b.dataset.ano != null) {
      const c = G.cands.get(+b.dataset.ano);
      if (!c) return;
      dislike(c.id, c.name);
      b.closest(".art")?.remove();
    } else if (b.dataset.act === "all") playList(shown, 0);
    else if (b.dataset.act === "again") {
      prefs.salt[key] = (prefs.salt[key] || 0) + 1;
      savePrefs();
      route();
    } else if (b.dataset.act === "copy") {
      const text = shown.map((t) => `${t.a} - ${t.t}`).join("\n");
      try {
        await navigator.clipboard.writeText(text);
        toast(`${shown.length} şarkı kopyalandı.`);
      } catch {
        toast("Kopyalanamadı; İndir'i dene.");
      }
    } else if (b.dataset.act === "txt") {
      const text =
        `${title}\n\n` + shown.map((t) => `${t.a} - ${t.t}`).join("\n") + "\n";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([text], { type: "text/plain;charset=utf-8" }),
      );
      a.download = `tini-${(key || "liste").replace(/[^a-z0-9-]+/gi, "-")}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
  };
}

function toggleLike(t) {
  if (prefs.sarki[t.key]) {
    delete prefs.sarki[t.key];
    toast("Beğendiklerinden çıkarıldı.");
  } else {
    prefs.sarki[t.key] = {
      t: t.t,
      a: t.a,
      aid: t.aid,
      img: t.img,
      dz: t.dz,
      sp: t.sp,
      uri: t.uri,
      z: Date.now(),
    };
    if (t.aid && t.yeni && !prefs.sev[t.aid]) {
      prefs.sev[t.aid] = { n: t.a, img: t.img, t: Date.now() };
      rebuildSoon();
    }
    toast("Beğendiklerine eklendi.");
  }
  savePrefs();
}
function dislike(aid, name) {
  if (!aid) return;
  prefs.sevme[aid] = { n: name, t: Date.now() };
  delete prefs.sev[aid];
  savePrefs();
  toast(`${name} artık önerilmeyecek.`);
}

// ---------- player ----------
const audio = $("#audio");
const bar = $("#player");
const player = { list: [], i: -1 };
async function playList(list, i) {
  player.list = list;
  player.i = i;
  const t = list[i];
  if (!t) return;
  document.body.classList.add("playing");
  bar.hidden = false;
  $(".pl-img", bar).src = t.img || "/favicon.svg";
  $(".pl-t", bar).textContent = t.t;
  $(".pl-a", bar).textContent = t.a;
  $(".pl-sp", bar).href = spLink(t);
  $(".pl-sp", bar).setAttribute("aria-label", svc().de + " aç");
  $(".pl-bar i", bar).style.width = "0";
  markPlaying();
  if (!t.dz) {
    const f = await api.bul(t.a, t.t).catch(() => null);
    if (player.list !== list || player.i !== i) return;
    if (f && f.id) {
      t.dz = f.id;
      if (!t.img && f.img) $(".pl-img", bar).src = t.img = f.img;
    } else {
      toast(`Bu şarkının önizlemesi yok; ↗ ile ${svc().de} aç.`);
      return;
    }
  }
  audio.src = onizleme(t.dz);
  audio.play().catch(() => {});
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.t,
      artist: t.a,
      album: "Tını · 30 sn önizleme",
      artwork: t.img ? [{ src: t.img, sizes: "250x250" }] : [],
    });
  }
}
function markPlaying() {
  $$(".tr.cur").forEach((el) => el.classList.remove("cur", "on"));
  if (player.list !== shown || player.i < 0) return;
  const el = $(`.tr[data-i="${player.i}"]`, view);
  if (el) (el.classList.add("cur"), el.classList.toggle("on", !audio.paused));
}
const next = (d = 1) => {
  if (player.i + d >= 0 && player.i + d < player.list.length)
    playList(player.list, player.i + d);
};
audio.addEventListener("ended", () => next(1));
audio.addEventListener("error", () => {
  if (audio.src) toast("Önizleme açılamadı.");
});
audio.addEventListener(
  "play",
  () => (document.body.classList.remove("paused"), markPlaying()),
);
audio.addEventListener(
  "pause",
  () => (document.body.classList.add("paused"), markPlaying()),
);
audio.addEventListener("timeupdate", () => {
  if (audio.duration)
    $(".pl-bar i", bar).style.width =
      (100 * audio.currentTime) / audio.duration + "%";
});
$(".pl-play", bar).onclick = () =>
  audio.paused ? audio.play().catch(() => {}) : audio.pause();
$(".pl-next", bar).onclick = () => next(1);
$(".pl-prev", bar).onclick = () => next(-1);
if ("mediaSession" in navigator) {
  navigator.mediaSession.setActionHandler("nexttrack", () => next(1));
  navigator.mediaSession.setActionHandler("previoustrack", () => next(-1));
}

// ---------- upload ----------
async function readFiles(fileList) {
  const files = {};
  for (const f of fileList) {
    if (/\.zip$/i.test(f.name))
      Object.assign(
        files,
        await unzip(await f.arrayBuffer(), /\.(json|csv|html?)$/i),
      );
    else if (/\.(json|csv|html?)$/i.test(f.name))
      files[f.name] = await f.text();
  }
  if (!Object.keys(files).length)
    throw new Error(
      "ZIP dosyası seç (Spotify'dan ya da Google Takeout'tan gelen dosyayı açmadan seçebilirsin).",
    );
  const parsed = readExport(files);
  if (
    !parsed.events.length &&
    !parsed.library.length &&
    !parsed.playlists.length
  )
    throw new Error(
      "Bu dosyalarda dinleme geçmişi bulamadım. Spotify'dan ya da Google Takeout'tan (YouTube Music) gelen ZIP'i olduğu gibi seç.",
    );
  return buildProfile(parsed);
}

function dropZone(id) {
  return `<label class="drop" id="${id}">
      <input type="file" accept=".zip,.json,.csv,.html,application/zip,application/json" multiple />
      <svg viewBox="0 0 24 24" aria-hidden="true">${I.up.slice(I.up.indexOf("<path"), -6)}</svg>
      <div class="big">Spotify ya da YouTube Music ZIP'ini bırak</div>
      <div class="small">ya da dokun ve seç · my_spotify_data.zip · takeout-….zip</div>
    </label>
    <div class="privacy">${I.lock}<span>Dosyan bu cihazda açılır ve burada kalır. Sunucuya yalnızca sanatçı adları gider (benzerlerini bulmak için).</span></div>
    <div class="err" role="alert" hidden></div>`;
}
function bindDrop(root, onDone) {
  const z = $(".drop", root);
  const err = $(".err", root);
  const go = async (list) => {
    err.hidden = true;
    loadingView("Dosyan okunuyor", 0.05);
    try {
      const p = await readFiles(list);
      profile = p;
      if (!store(PKEY, p)) {
        p.tracks = p.tracks.slice(0, 300);
        p.known = p.known.slice(0, 4000);
        store(PKEY, p);
      }
      G = null;
      onDone();
    } catch (e) {
      route();
      setTimeout(() => {
        const er = $(".err", view);
        if (er) ((er.textContent = e.message), (er.hidden = false));
      });
    }
  };
  $("input", z).onchange = (e) =>
    e.target.files.length && go([...e.target.files]);
  z.ondragover = (e) => (e.preventDefault(), z.classList.add("over"));
  z.ondragleave = () => z.classList.remove("over");
  z.ondrop = (e) => (
    e.preventDefault(),
    z.classList.remove("over"),
    go([...e.dataTransfer.files])
  );
}

const CREDIT = `<p class="small credit">Sanatçı, şarkı, tür ve 30 sn önizlemeler <a href="https://www.deezer.com" target="_blank" rel="noopener">Deezer</a>'dan; ruh hâli etiketleri <a href="https://musicbrainz.org" target="_blank" rel="noopener">MusicBrainz</a>'den (CC0) gelir. Tını; Spotify, YouTube Music ya da Deezer ile bağlantılı değildir, onlar tarafından onaylanmamıştır.</p>`;

// ---------- views ----------
function introView() {
  view.innerHTML = `<section class="intro">
    <div>
      <h1>Algoritmanın sana <em>çalmadığı</em> şarkılar.</h1>
      <p class="sub">Dinleme geçmişini yükle; hiç dinlemediğin sanatçıları, ruh hâline göre listeleri, haftanın keşfini ve unuttuğun favorilerini bul.</p>
      <div class="sec">${dropZone("drop")}</div>
      <div class="or">verin henüz gelmediyse</div>
      <div class="row-btns"><a class="btn pri" href="#/benzer">Bir şarkı seç, benzerlerini bul</a>
      <a class="btn" href="#/basla">Sevdiğin sanatçılarla başla</a></div>
    </div>
    <div>
      <h2>Verini nasıl alırsın?</h2>
      <p class="sub" style="margin-bottom:14px">Her servis sana kendi verini verir.</p>
      <div class="chips svc" role="tablist" style="margin-bottom:14px">
        <button class="chip on" data-svc="sp" role="tab" aria-selected="true">Spotify</button>
        <button class="chip" data-svc="yt" role="tab" aria-selected="false">YouTube Music</button>
      </div>
      <ol class="steps" data-steps="yt" hidden>
        <li><div><b>Google Takeout'u aç.</b> <span><a href="https://takeout.google.com/" target="_blank" rel="noopener">takeout.google.com</a> → "Tümünün seçimini kaldır".</span></div></li>
        <li><div><b>"YouTube ve YouTube Music"i işaretle.</b> <span>"Tüm YouTube verileri dahil"e bas; yalnızca "geçmiş" ve "müzik kütüphanesi" kalsın.</span></div></li>
        <li><div><b>"Birden fazla biçim" → geçmiş: JSON.</b> <span>(HTML de olur.) Sonra "Dışa aktarma oluştur". Genelde birkaç dakika ile birkaç saat sürer.</span></div></li>
        <li><div><b>E-postadaki ZIP'i buraya bırak.</b> <span>Açmana gerek yok. YouTube dinleme süresini kaydetmez; dakikalar tahminî olur.</span></div></li>
      </ol>
      <ol class="steps" data-steps="sp">
        <li><div><b>Gizlilik sayfasını aç.</b> <span><a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noopener">spotify.com/account/privacy</a> (Hesap → Hesap gizliliği).</span></div></li>
        <li><div><b>"Genişletilmiş dinleme geçmişi"ni işaretle.</b> <span>Tüm yılların, atladığın şarkılar dahil. En iyi öneriler bununla. Daha hızlısı: "Hesap verisi" (son 1 yıl, ~5 gün).</span></div></li>
        <li><div><b>E-postayı onayla, bekle.</b> <span>Hazır olunca Spotify bağlantı yollar (en fazla 30 gün).</span></div></li>
        <li><div><b>ZIP'i buraya bırak.</b> <span>Açmana gerek yok.</span></div></li>
      </ol>
    </div>
  </section>
  ${CREDIT}`;
  bindDrop(view, () => {
    location.hash = "#/";
    route();
  });
  $$("[data-svc]", view).forEach(
    (b) =>
      (b.onclick = () => {
        $$("[data-svc]", view).forEach((x) => {
          x.classList.toggle("on", x === b);
          x.setAttribute("aria-selected", x === b);
        });
        $$("[data-steps]", view).forEach(
          (o) => (o.hidden = o.dataset.steps !== b.dataset.svc),
        );
      }),
  );
}

let picks = load("tini-secim", []);
function quickView() {
  view.innerHTML = `<section class="lhead"><span class="tag">Hızlı başlangıç</span>
    <h1>Sevdiğin sanatçılar</h1>
    <p class="sub">En az 3 sanatçı seç. Tam geçmişin gelince yükle; öneriler keskinleşir.</p></section>
    <form class="search" role="search"><input type="search" placeholder="Sanatçı ara: Duman, Sezen Aksu, Radiohead…" aria-label="Sanatçı ara" autocomplete="off" /></form>
    <div class="results" id="res"></div>
    <div class="picked"><span><b id="pn">${picks.length}</b> seçildi</span><button class="btn pri" id="pgo" ${picks.length < 3 ? "disabled" : ""}>Önerileri getir</button></div>`;
  const res = $("#res");
  const show = (list) => {
    res.innerHTML = list
      .map(
        (
          a,
        ) => `<button class="pick${picks.some((p) => p.id === a.id) ? " on" : ""}" data-id="${a.id}">
        <img src="${esc(a.img)}" alt="" loading="lazy" /><b>${esc(a.name)}</b><span class="small">${compact.format(a.fans)} hayran</span></button>`,
      )
      .join("");
    res.onclick = (e) => {
      const b = e.target.closest(".pick");
      if (!b) return;
      const a = list.find((x) => x.id === +b.dataset.id);
      const i = picks.findIndex((p) => p.id === a.id);
      if (i >= 0) picks.splice(i, 1);
      else picks.push(a);
      b.classList.toggle("on", i < 0);
      store("tini-secim", picks);
      $("#pn").textContent = picks.length;
      $("#pgo").disabled = picks.length < 3;
    };
  };
  show(picks);
  let t = 0;
  const inp = $(".search input");
  const look = async () => {
    const q = inp.value.trim();
    if (!q) return show(picks);
    const r = await api.ara(q).catch(() => ({ data: [] }));
    if (inp.value.trim() === q) show(r.data);
  };
  inp.oninput = () => (clearTimeout(t), (t = setTimeout(look, 280)));
  $(".search").onsubmit = (e) => (e.preventDefault(), look());
  $("#pgo").onclick = () => {
    profile = pickProfile(picks);
    store(PKEY, profile);
    G = null;
    location.hash = "#/";
  };
}

function weekInfo() {
  const { w } = M.isoWeek();
  return `${w}. hafta`;
}

async function homeView() {
  const g = await graph();
  const fresh = M.rankNew(g, prefs);
  const week = M.weekList(g, prefs);
  const fg = forgotten(profile, 12);
  const hours = Math.round(profile.totalMs / 3600000);
  const yil = yearsOf(profile)[0];
  const imgs = week
    .slice(0, 4)
    .map((t) => `<img src="${esc(t.img)}" alt="" />`)
    .join("");
  const basis =
    profile.kind === "secim"
      ? `Seçtiğin ${profile.artists.length} sanatçıya göre. Spotify ya da YouTube Music verin gelince yükle; isabet artar.`
      : `${fmt.format(profile.nArtists)} sanatçı, ${fmt.format(hours)} saatlik dinlemene göre.`;
  view.innerHTML = `<section class="hello">
      <h1>${fresh.length ? `Bu hafta <em style="font-style:normal;color:var(--acc)">${week.length} yeni ses</em>.` : "Hoş geldin."}</h1>
      <p class="sub">${esc(basis)}</p>
      ${yil ? `<a class="yil" href="#/ozet/${yil}"><div><b>${yil} yıl özetin hazır</b><span>Wrapped'tan önce, kendi verinden. Karşılaştır.</span></div><i>→</i></a>` : ""}
      <a class="week" href="#/hafta"><div class="mosaic">${imgs}</div>
        <div><span class="tag">Sana özel keşif · ${weekInfo()}</span><h2>Haftanın Keşfi</h2>
        <p>Hiç dinlemediğin ${week.length} sanatçıdan birer şarkı. Pazartesi yenilenir.</p></div></a>
    </section>
    <section class="sec"><div class="sec-h"><h2>Ruh hâline göre</h2><a href="#/modlar">Hepsi</a></div>
      <div class="moods">${Object.entries(M.MOODS)
        .map(
          ([k, m]) =>
            `<a class="mood" href="#/mod/${k}" style="--c:${m.renk}"><b>${m.ad}</b><span>${m.alt}</span></a>`,
        )
        .join("")}</div></section>
    <a class="like-cta sec" href="#/benzer"><span><b>Buna benzer</b>Bir şarkı ya da albüm seç, onun gibilerini bulayım.</span><i aria-hidden="true">→</i></a>
    <section class="sec"><div class="sec-h"><h2>İlk defa dinle</h2><a href="#/kesfet">Tümü</a></div>
      <div class="rail">${fresh
        .slice(0, 14)
        .map(
          (
            c,
          ) => `<a class="acard" href="#/kesfet/${c.id}">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy" />` : '<div class="ph"></div>'}
          <b>${esc(c.name)}</b><span>${esc(M.why(c))} sevenlere</span></a>`,
        )
        .join("")}</div></section>
    ${
      fg.length
        ? `<section class="sec"><div class="sec-h"><h2>Unuttuğun favoriler</h2><a href="#/unuttun">Listeyi aç</a></div>
      <p class="small" style="margin:-6px 0 0">Bir zamanlar çok dinleyip aylardır açmadıkların.</p>
      <ol class="tracks" id="fg"></ol></section>`
        : ""
    }
    <section class="sec" id="genres" hidden><div class="sec-h"><h2>Türlerin</h2></div><div class="chips"></div></section>
    ${
      !["genis", "youtube"].includes(profile.kind)
        ? `<section class="sec"><div class="note">${
            profile.kind === "secim"
              ? "Şu an seçtiğin sanatçılara bakıyorum."
              : "Hesap verisi yalnızca son bir yılı içerir."
          } <b>Genişletilmiş dinleme geçmişi</b> yüklersen atladıklarını ve eski favorilerini de bilirim. <a href="#/profil" style="color:var(--acc2);font-weight:700">Yükle</a></div></section>`
        : ""
    }`;
  if (fg.length) {
    const list = fg.slice(0, 5).map((t) => fgTrack(g, t));
    shown = list;
    $("#fg").innerHTML = list.map(trackRow).join("");
    bindTracks(view, { key: "unuttun", title: "Unuttuğun favoriler" });
  }
  g.ready.then(() => {
    const sec = $("#genres", view);
    const genres = M.myGenres(g).slice(0, 10);
    if (!sec || !genres.length) return;
    $(".chips", sec).innerHTML = genres
      .map(
        (x) =>
          `<a class="chip" href="#/tur/${x.id}">${esc(x.name)}<small>${x.n}</small></a>`,
      )
      .join("");
    sec.hidden = false;
  });
}

function fgTrack(g, t) {
  const seed = g.seeds.find((s) => t.k.startsWith(s.k + "|"));
  return {
    key: "sp" + t.k,
    t: t.s,
    a: t.a,
    aid: seed && seed.id,
    img: seed ? seed.img : "",
    dz: null,
    uri: t.uri,
    sp:
      t.uri && t.uri.startsWith("spotify:track:")
        ? "https://open.spotify.com/track/" + t.uri.slice(14)
        : "",
    yeni: false,
    neden: `${t.p} kez · son: ${new Date(t.last).toLocaleDateString("tr-TR", { month: "long", year: "numeric" })}`,
  };
}

async function discoverView(focus) {
  const g = await graph();
  const derin = sessionStorage.getItem("tini-derin") === "1";
  const all = M.rankNew(g, prefs, { derin });
  let n = 10;
  if (focus) {
    const i = all.findIndex((c) => c.id === +focus);
    if (i > 0) all.unshift(...all.splice(i, 1));
  }
  view.innerHTML = `<section class="lhead"><span class="tag">İlk defa dinle</span>
      <h1>Hiç dinlemediğin sanatçılar</h1>
      <p class="sub">Geçmişinde bir kez bile olmayan, sevdiklerine yakın sesler. Beğendiklerin yeni önerileri besler; ⊘ ile bir daha görmezsin.</p>
      <div class="chips" style="margin-top:16px">
        <button class="chip${derin ? "" : " on"}" data-derin="0">Öne çıkanlar</button>
        <button class="chip${derin ? " on" : ""}" data-derin="1">Az bilinenler</button>
      </div></section>
    <div class="arts" id="arts"></div>
    <div class="more"><button class="btn" id="more">Daha fazla</button></div>`;
  $$("[data-derin]").forEach(
    (b) =>
      (b.onclick = () => {
        sessionStorage.setItem("tini-derin", b.dataset.derin);
        discoverView();
      }),
  );
  shown = [];
  bindTracks(view, { key: "kesfet", title: "İlk defa dinle" });
  const arts = $("#arts");
  const draw = async (from, to) => {
    const part = all.slice(from, to);
    await M.ensureKart(
      g,
      part.map((c) => c.id),
      api,
    );
    const html = part
      .map((c) => {
        const ts = (g.kart.get(c.id)?.tracks || [])
          .slice(0, 3)
          .map((t) => M.newTrack(g, c, t, ""));
        const start = shown.length;
        shown.push(...ts);
        const liked = !!prefs.sev[c.id];
        return `<article class="art" data-aid="${c.id}">
          <div class="art-h">${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy" />` : '<div class="ph"></div>'}
            <div style="min-width:0"><h3>${esc(c.name)}</h3><p>Şunlara yakın: ${esc(M.why(c))}</p>
            <p class="small">${compact.format(c.fans)} hayran${
              g.kart.get(c.id)?.genres?.length
                ? " · " +
                  esc(
                    g.kart
                      .get(c.id)
                      .genres.map((x) => x.name)
                      .join(", "),
                  )
                : ""
            }</p></div>
            <div class="acts"><button class="ib${liked ? " liked" : ""}" data-alike="${c.id}" aria-label="Sanatçıyı beğen">${liked ? I.heart : I.heartO}</button>
            <button class="ib" data-ano="${c.id}" aria-label="Bu sanatçıyı önerme">${I.no}</button></div></div>
          <ol class="tracks">${ts.map((t, k) => trackRow(t, start + k)).join("")}</ol></article>`;
      })
      .join("");
    arts.insertAdjacentHTML("beforeend", html);
    $("#more").hidden = to >= all.length;
    markPlaying();
  };
  await draw(0, n);
  $("#more").onclick = async (e) => {
    e.target.disabled = true;
    await draw(n, (n += 10));
    e.target.disabled = false;
  };
}

async function moodsView() {
  const g = await graph();
  await g.ready;
  const genres = M.myGenres(g);
  view.innerHTML = `<section class="lhead"><span class="tag">Listeler</span><h1>Ruh hâli</h1>
      <p class="sub">Her liste senin sevdiklerinle hiç dinlemediğin sanatçıları karıştırır; en az %60'ı yenidir.</p></section>
    <div class="moods" style="margin-top:18px">${Object.entries(M.MOODS)
      .map(
        ([k, m]) =>
          `<a class="mood" href="#/mod/${k}" style="--c:${m.renk}"><b>${m.ad}</b><span>${m.alt}</span></a>`,
      )
      .join("")}</div>
    <section class="sec"><div class="sec-h"><h2>Türe göre</h2></div>
      <div class="chips">${genres.map((x) => `<a class="chip" href="#/tur/${x.id}">${esc(x.name)}</a>`).join("")}</div></section>
    <section class="sec"><div class="sec-h"><h2>Diğer</h2></div><div class="chips">
      <a class="chip" href="#/benzer">Buna benzer</a><a class="chip" href="#/hafta">Haftanın Keşfi</a><a class="chip" href="#/unuttun">Unuttuğun favoriler</a>
      <a class="chip" href="#/begendim">Beğendiklerim</a></div></section>`;
}

function tagNote(g) {
  const names = [
    ...g.seeds.map((s) => s.n),
    ...M.rankNew(g, prefs)
      .slice(0, 90)
      .map((c) => c.name),
  ];
  const have = names.filter((n) => api.etiketVar(n) !== null).length;
  if (have >= names.length * 0.9) return "";
  return `<div class="note">Sanatçıların ruh hâli etiketleri geliyor (${have}/${names.length}); liste her açılışta biraz daha isabetli olur. <button data-reload>Şimdi güncelle</button></div>`;
}

async function moodView(k) {
  const m = M.MOODS[k];
  if (!m) return (location.hash = "#/modlar");
  const g = await graph();
  await g.ready;
  const key = "mod-" + k;
  const tracks = M.moodList(g, prefs, k, tagsOf, {
    salt: prefs.salt[key] || 0,
  });
  listView({
    tag: "Ruh hâli",
    title: m.ad,
    sub:
      esc(m.alt) + (m.gece ? " · gece dinlediğin sanatçılar öne çıkar." : ""),
    color: m.renk,
    tracks,
    key,
    canRefresh: true,
    note: tagNote(g),
    empty:
      "Bu ruh hâline uyan yeterli şarkı bulamadım. Biraz sonra tekrar dene; etiketler geldikçe liste dolar.",
  });
  const r = $("[data-reload]");
  if (r) r.onclick = () => route();
}

async function genreView(id) {
  const g = await graph();
  await g.ready;
  const gen = M.myGenres(g).find((x) => x.id === +id) || { name: "Tür" };
  const key = "tur-" + id;
  listView({
    tag: "Tür",
    title: gen.name,
    sub: "Bu türde sevdiklerin ve hiç dinlemediklerin.",
    tracks: M.genreList(g, prefs, +id, { salt: prefs.salt[key] || 0 }),
    key,
    canRefresh: true,
  });
}

async function weekView() {
  const g = await graph();
  listView({
    tag: "Sana özel keşif · " + weekInfo(),
    title: "Haftanın Keşfi",
    sub: "Hiç dinlemediğin sanatçılardan birer şarkı. Hafta boyunca aynı kalır, pazartesi yenilenir.",
    tracks: M.weekList(g, prefs),
    key: "hafta",
    canRefresh: false,
  });
}

async function forgottenView() {
  const g = await graph();
  listView({
    tag: "Senin geçmişin",
    title: "Unuttuğun favoriler",
    sub: "Bir zamanlar çok dinleyip en az beş aydır açmadıkların.",
    tracks: forgotten(profile, 40).map((t) => fgTrack(g, t)),
    key: "unuttun",
    empty: ["genis", "youtube"].includes(profile.kind)
      ? "Unuttuğun bir favori yok; hepsini hâlâ dinliyorsun."
      : "Bunun için uzun bir geçmiş gerekir: genişletilmiş dinleme geçmişini yükle.",
  });
}

function likedView() {
  const list = Object.entries(prefs.sarki)
    .sort((a, b) => b[1].z - a[1].z)
    .map(([key, s]) => ({ key, ...s, yeni: false, neden: "" }));
  listView({
    tag: "Kitaplığın",
    title: "Beğendiklerim",
    sub: "♥ verdiğin şarkılar. Bu cihazda saklanır.",
    tracks: list,
    key: "begendim",
    empty: "Henüz bir şey beğenmedin. Listelerdeki ♡ düğmesine bas.",
  });
}

function profileView() {
  const p = profile;
  const hrs = Math.round(p.totalMs / 3600000);
  const tries = p.listens + p.skips;
  const maxH = Math.max(1, ...p.hours);
  const topA = p.artists.slice(0, 10);
  const maxA = Math.max(1, ...topA.map((a) => a.ms));
  const topT = p.tracks.filter((t) => t.p).slice(0, 10);
  const maxT = Math.max(1, ...topT.map((t) => t.p));
  const d = (t) =>
    new Date(t).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
  const kind = {
    genis: "Genişletilmiş dinleme geçmişi",
    hesap: "Hesap verisi (son 1 yıl)",
    kitaplik: "Kitaplık",
    secim: "Seçtiğin sanatçılar",
    youtube: "YouTube Music geçmişi (Google Takeout)",
  }[p.kind];
  const yt = p.kind === "youtube";
  const genres = G ? M.myGenres(G).slice(0, 8) : [];
  const maxG = Math.max(1, ...genres.map((g) => g.w));
  view.innerHTML = `<section class="lhead"><span class="tag">${esc(kind)}</span><h1>Dinleme kimliğin</h1>
      ${
        yearsOf(p).length
          ? `<div class="chips" style="margin-top:14px">${yearsOf(p)
              .map((y) => `<a class="chip" href="#/ozet/${y}">${y} özeti</a>`)
              .join("")}</div>`
          : ""
      }
      ${p.nEvents ? `<p class="sub">${d(p.from)} – ${d(p.to)}</p>` : ""}</section>
    ${
      p.nEvents
        ? `<div class="stats">
      <div class="stat"><b>${fmt.format(hrs)}</b><span>${yt ? "saat (tahminî)" : "saat dinleme"}</span></div>
      <div class="stat"><b>${fmt.format(p.listens)}</b><span>şarkı dinlendi</span></div>
      <div class="stat"><b>${fmt.format(p.nArtists)}</b><span>sanatçı</span></div>
      ${
        yt
          ? `<div class="stat"><b>—</b><span>atlama (YouTube kaydetmez)</span></div>`
          : `<div class="stat"><b>%${tries ? Math.round((100 * p.skips) / tries) : 0}</b><span>atlama oranı</span></div>`
      }</div>
    <div class="two sec">
      <section><h2 style="margin-bottom:12px">En çok dinlediğin sanatçılar</h2><ol class="bars">${topA
        .map(
          (a) =>
            `<li style="--w:${(100 * a.ms) / maxA}%"><span>${esc(a.n)}</span><small>${fmt.format(Math.round(a.ms / 3600000))} sa</small></li>`,
        )
        .join("")}</ol></section>
      <section><h2 style="margin-bottom:12px">En çok dinlediğin şarkılar</h2><ol class="bars">${topT
        .map(
          (t) =>
            `<li style="--w:${(100 * t.p) / maxT}%"><span>${esc(t.s)} <span class="small">· ${esc(t.a)}</span></span><small>${t.p}×</small></li>`,
        )
        .join("")}</ol></section></div>
    <section class="sec"><h2 style="margin-bottom:12px">Günün hangi saatinde</h2>
      <div class="hours" role="img" aria-label="Saatlere göre dinleme">${p.hours.map((h) => `<i style="height:${(100 * h) / maxH}%"></i>`).join("")}</div>
      <div class="hours-x"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div></section>`
        : `<p class="sub">Seçtiğin sanatçılar: ${p.artists.map((a) => esc(a.n)).join(", ")}.</p>`
    }
    ${
      genres.length
        ? `<section class="sec"><h2 style="margin-bottom:12px">Türlerin</h2><ol class="bars">${genres
            .map(
              (g) =>
                `<li style="--w:${(100 * g.w) / maxG}%"><span>${esc(g.name)}</span><small>${g.n} sanatçı</small></li>`,
            )
            .join("")}</ol></section>`
        : ""
    }
    <section class="sec"><h2 style="margin-bottom:12px">Yeni veri</h2>${dropZone("drop2")}</section>
    <section class="sec"><div class="row-btns">
      <button class="btn danger" id="wipe">Verimi sil</button></div>
      <p class="small">Geçmişin, beğenilerin ve önbellek bu cihazdan silinir. Sunucuda senden bir şey saklanmaz.</p></section>
    ${CREDIT}`;
  bindDrop(view, () => {
    location.hash = "#/";
    route();
  });
  $("#wipe").onclick = () => {
    if (!confirm("Tüm verin bu cihazdan silinsin mi?")) return;
    for (const k of [PKEY, TKEY, "tini-secim"]) localStorage.removeItem(k);
    clearCache();
    profile = null;
    G = null;
    prefs = { sev: {}, sevme: {}, sarki: {}, salt: {} };
    picks = [];
    audio.pause();
    bar.hidden = true;
    document.body.classList.remove("playing");
    location.hash = "#/";
    toast("Silindi.");
  };
}

// ---------- like this one ----------
const SON = "tini-benzer-son";
function pickRow(x, kind) {
  return `<li><a class="seed" href="#/benzer/${kind}/${x.id}">
    ${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy" />` : '<span class="ph"></span>'}
    <span class="seed-txt"><b>${esc(x.t)}</b><span>${esc(x.a)}</span></span>
    <span class="seed-k">${kind === "a" ? "Albüm" : "Şarkı"}</span></a></li>`;
}
function likeSearchView() {
  const son = load(SON, []);
  view.innerHTML = `<section class="lhead"><span class="tag">Buna benzer</span>
      <h1>Bir şarkı ya da albüm seç</h1>
      <p class="sub">Onun gibi şarkılar bulayım: aynı türde, yakın tempoda, aynı dönemden, benzer sanatçılardan.</p></section>
    <form class="search" role="search"><input type="search" placeholder="Şarkı ya da albüm: Bal, Duman, OK Computer…" aria-label="Şarkı ya da albüm ara" autocomplete="off" /></form>
    <div id="res">${
      son.length
        ? `<section class="sec"><h2 style="margin-bottom:10px">Son seçtiklerin</h2><ul class="seeds">${son.map((x) => pickRow(x, x.k)).join("")}</ul></section>`
        : ""
    }</div>`;
  const inp = $(".search input", view);
  const res = $("#res", view);
  let t = 0;
  const look = async () => {
    const q = inp.value.trim();
    if (!q) return;
    const r = await api.arama(q).catch(() => ({ tracks: [], albums: [] }));
    if (inp.value.trim() !== q) return;
    res.innerHTML =
      (r.tracks.length
        ? `<section class="sec"><h2 style="margin-bottom:10px">Şarkılar</h2><ul class="seeds">${r.tracks.map((x) => pickRow(x, "t")).join("")}</ul></section>`
        : "") +
        (r.albums.length
          ? `<section class="sec"><h2 style="margin-bottom:10px">Albümler</h2><ul class="seeds">${r.albums.map((x) => pickRow(x, "a")).join("")}</ul></section>`
          : "") ||
      `<div class="empty">"${esc(q)}" için bir şey bulamadım.</div>`;
  };
  inp.oninput = () => (clearTimeout(t), (t = setTimeout(look, 300)));
  $(".search", view).onsubmit = (e) => (e.preventDefault(), look());
  inp.focus({ preventScroll: true });
}
async function likeView(kind, id) {
  if (!["t", "a"].includes(kind) || !/^\d+$/.test(id || ""))
    return (location.hash = "#/benzer");
  loadingView("Seçtiğin dinleniyor", 0.05);
  const seed = await seedOf(kind, id, api);
  const son = load(SON, []).filter((x) => !(x.k === kind && x.id === seed.id));
  son.unshift({ k: kind, id: seed.id, t: seed.t, a: seed.a, img: seed.img });
  store(SON, son.slice(0, 8));
  const known = new Set(profile ? profile.known : []);
  const yalniz =
    !!profile && sessionStorage.getItem("tini-yalniz-yeni") === "1";
  const tracks = await likeThis(seed, api, {
    known,
    sevme: prefs.sevme,
    yalnizYeni: yalniz,
    onStep: (s, f) => loadingView(s, f),
  });
  // A playlist: the picked song (or the album's best-known one) first, the similar ones after.
  const src =
    kind === "a"
      ? seed.top
      : {
          id: seed.id,
          t: seed.t,
          a: seed.a,
          aid: seed.aid,
          img: seed.img,
          dur: seed.dur,
        };
  const first =
    src && src.id
      ? {
          key: "dz" + src.id,
          t: src.t,
          a: src.a,
          aid: src.aid,
          img: src.img || seed.img,
          dz: src.id,
          uri: "",
          sp: "",
          yeni: false,
          dur: src.dur || 0,
          neden:
            kind === "a"
              ? "Albümün en bilinen şarkısı · listeyi açar"
              : "Seçtiğin şarkı · listeyi açar",
        }
      : null;
  const list = first ? [first, ...tracks] : tracks;
  const mins = Math.round(list.reduce((a, t) => a + (t.dur || 0), 0) / 60);
  const bits = [esc(seed.a)];
  if (seed.bpm) bits.push(`tempo ${Math.round(seed.bpm)} BPM`);
  if (seed.genres && seed.genres[0]) bits.push(esc(seed.genres[0].name));
  if (seed.yil) bits.push(seed.yil);
  listView({
    tag:
      "Çalma listesi · " +
      (kind === "a" ? "bu albüme benzer" : "bu şarkıya benzer"),
    title: `${seed.t} gibi`,
    sub:
      bits.join(" · ") +
      `<br>${list.length} şarkı${mins ? ` · yaklaşık ${mins} dk` : ""}`,
    tracks: list,
    key: "benzer",
    note: `<div class="chips" style="margin-top:14px">
        ${
          profile
            ? `<button class="chip${yalniz ? "" : " on"}" data-yeni="0">Hepsi</button><button class="chip${yalniz ? " on" : ""}" data-yeni="1">Yalnız yeni sanatçılar</button>`
            : ""
        }
        <a class="chip" href="#/benzer">Başka şarkı seç</a></div>`,
    empty: "Buna benzer bir şey bulamadım; başka bir şarkı dene.",
  });
  const cover = seed.img
    ? `<img class="seed-cover" src="${esc(seed.img)}" alt="" />`
    : "";
  $(".lhead", view).insertAdjacentHTML("afterbegin", cover);
  if (first) $(".tracks", view)?.classList.add("pl");
  $$("[data-yeni]", view).forEach(
    (b) =>
      (b.onclick = () => {
        sessionStorage.setItem("tini-yalniz-yeni", b.dataset.yeni);
        route();
      }),
  );
}

// ---------- router ----------
async function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  const [r, arg] = parts;
  const tab = {
    "": "bugun",
    kesfet: "kesfet",
    modlar: "modlar",
    mod: "modlar",
    tur: "modlar",
    hafta: "bugun",
    benzer: "kesfet",
    unuttun: "bugun",
    begendim: "begendim",
    profil: "profil",
    ozet: "profil",
  }[r];
  $$("[data-tab]").forEach((a) =>
    a.classList.toggle("on", a.dataset.tab === tab),
  );
  if (r === "basla") return quickView();
  // "Like this one" works without an export too.
  if (r === "benzer") {
    try {
      if (arg) await likeView(arg, parts[2]);
      else likeSearchView();
    } catch (e) {
      view.innerHTML = `<div class="empty"><h2>Şu an olmadı</h2><p>${esc(e.message || "Bir şey ters gitti.")}</p><a class="btn pri" href="#/benzer">Başka şarkı seç</a></div>`;
    }
    return;
  }
  if (!profile) return introView();
  try {
    if (r === "") await homeView();
    else if (r === "kesfet") await discoverView(arg);
    else if (r === "modlar") await moodsView();
    else if (r === "mod") await moodView(arg);
    else if (r === "tur") await genreView(arg);
    else if (r === "hafta") await weekView();
    else if (r === "unuttun") await forgottenView();
    else if (r === "begendim") likedView();
    else if (r === "profil") profileView();
    else if (r === "ozet" && parts[2] === "paylas")
      await shareView({ view, profile, api, year: arg, toast });
    else if (r === "ozet")
      await yearView({ view, profile, api, year: arg, toast });
    else location.hash = "#/";
  } catch (e) {
    console.warn(e);
    view.innerHTML = `<div class="empty"><h2>Şu an olmadı</h2><p>${esc(e.message || "Bir şey ters gitti.")}</p>
      <button class="btn pri" onclick="location.reload()">Tekrar dene</button></div>`;
  }
  view.focus({ preventScroll: true });
}
window.addEventListener("hashchange", () => {
  window.scrollTo(0, 0);
  route();
});
route();
