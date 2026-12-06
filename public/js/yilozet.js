// Year in review ("Tını 2026"): story slides from the listener's own export, a comparison with
// the window Spotify's Wrapped counts, and a 1080x1920 picture to save or share.

import { WRAP_END } from "./profil.js";

const MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];
const fmt = new Intl.NumberFormat("tr-TR");
const mins = (ms) => Math.round(ms / 60000);
const $ = (s, el = document) => el.querySelector(s);

export function persona(hours) {
  const sum = (a, b) => hours.slice(a, b).reduce((x, y) => x + y, 0);
  const parts = [
    ["Sabahçı", "Güne müzikle başlıyorsun.", sum(5, 11)],
    ["Gündüzcü", "En çok gün ortasında dinliyorsun.", sum(11, 17)],
    ["Akşamcı", "Gün bitince kulaklıklar takılıyor.", sum(17, 22)],
    ["Gece kuşu", "Şehir uyurken sen dinliyorsun.", sum(22, 24) + sum(0, 5)],
  ];
  const best = parts.sort((a, b) => b[2] - a[2])[0];
  const peak = hours.indexOf(Math.max(...hours));
  return { ad: best[0], alt: best[1], saat: peak };
}

export function yearsOf(profile) {
  return Object.keys(profile.yillar || {})
    .map(Number)
    .filter((y) => profile.yillar[y].p >= 20)
    .sort((a, b) => b - a);
}

async function images(api, names) {
  const out = {};
  await Promise.all(
    names.map(async (n) => {
      const r = await api.sanatci(n).catch(() => null);
      out[n] = (r && r.img) || "";
    }),
  );
  return out;
}

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const dayStr = (d) => {
  const [y, m, g] = d.split("-").map(Number);
  return `${g} ${MONTHS[m - 1]}`;
};

function slides(Y, img, yt) {
  const S = [];
  const p = persona(Y.hours);
  const topM = Y.months.indexOf(Math.max(...Y.months));
  const a0 = Y.artists[0];
  const t0 = Y.tracks[0];
  S.push({
    c: "#ff7a3d",
    h: `<span class="st-k">Tını · ${Y.y}</span><h2 class="st-big">${Y.y}<br />böyle geçti.</h2>
      <p>${yt ? "YouTube Music Recap'i" : "Spotify Wrapped'ı"} beklemeden, kendi dosyandan. Dokun, geç.</p>`,
  });
  S.push({
    c: "#b48cff",
    h: `<span class="st-k">Bu yıl</span><h2 class="st-big">${fmt.format(mins(Y.ms))}</h2><p class="st-u">${yt ? "dakika (tahminî)" : "dakika dinledin"}</p>
      <p>Yani ${fmt.format(Math.round(Y.ms / 86400000))} tam gün. ${Y.days} gün müziksiz geçmedi; ${fmt.format(Y.nArtists)} sanatçı, ${fmt.format(Y.nTracks)} şarkı.</p>`,
  });
  if (a0)
    S.push({
      c: "#ff5fa2",
      h: `<span class="st-k">Yılın sanatçısı</span>${img[a0.n] ? `<img class="st-img" src="${esc(img[a0.n])}" alt="" crossorigin="anonymous" />` : ""}
      <h2 class="st-mid">${esc(a0.n)}</h2><p>${fmt.format(mins(a0.ms))} dakika · ${fmt.format(a0.p)} kez</p>`,
    });
  S.push({
    c: "#7fc8a9",
    h: `<span class="st-k">En çok dinlediğin 5 sanatçı</span><ol class="st-list">${Y.artists
      .slice(0, 5)
      .map(
        (a) =>
          `<li>${img[a.n] ? `<img src="${esc(img[a.n])}" alt="" />` : "<i></i>"}<b>${esc(a.n)}</b><small>${fmt.format(mins(a.ms))} dk</small></li>`,
      )
      .join("")}</ol>`,
  });
  if (t0)
    S.push({
      c: "#e5c35c",
      h: `<span class="st-k">Yılın şarkısı</span><h2 class="st-mid">${esc(t0.s)}</h2><p class="st-u">${esc(t0.a)}</p>
      <p>${fmt.format(t0.p)} kez çaldın.${Y.topDay ? ` En yoğun günün ${dayStr(Y.topDay.d)}: ${fmt.format(mins(Y.topDay.ms))} dakika.` : ""}</p>`,
    });
  S.push({
    c: "#8aa1ff",
    h: `<span class="st-k">En çok dinlediğin 5 şarkı</span><ol class="st-list st-num">${Y.tracks
      .slice(0, 5)
      .map(
        (t) =>
          `<li><b>${esc(t.s)}<small>${esc(t.a)}</small></b><small>${t.p}×</small></li>`,
      )
      .join("")}</ol>`,
  });
  S.push({
    c: "#ffb26b",
    h: `<span class="st-k">Dinleme saatin</span><h2 class="st-mid">${p.ad}</h2><p>${p.alt} En yoğun saat ${String(p.saat).padStart(2, "0")}:00.</p>
      <div class="st-bars">${Y.months.map((m, i) => `<i style="height:${(100 * m) / Math.max(1, ...Y.months)}%" title="${MONTHS[i]}"></i>`).join("")}</div>
      <p class="st-s">En yoğun ayın: ${MONTHS[topM]}</p>`,
  });
  if (!Y.firstYear && Y.nNew)
    S.push({
      c: "#7fc8a9",
      h: `<span class="st-k">Keşiflerin</span><h2 class="st-big">${fmt.format(Y.nNew)}</h2><p class="st-u">yeni sanatçı</p>
      <p>İlk kez bu yıl dinlediklerin. En çok tutunanlar: ${Y.newTop
        .slice(0, 3)
        .map((a) => esc(a.n))
        .join(", ")}.</p>`,
    });
  S.push({
    c: "#ff7a3d",
    h: `<span class="st-k">Özetin</span><div class="st-card"><canvas></canvas></div>`,
    card: true,
  });
  return S;
}

// ---------- share card ----------
function loadImg(src) {
  return new Promise((res) => {
    if (!src) return res(null);
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}
function fit(ctx, text, max) {
  let t = text;
  while (ctx.measureText(t).width > max && t.length > 2) t = t.slice(0, -2);
  return t === text ? t : t.trimEnd() + "…";
}
export async function drawCard(cv, Y, img, yt) {
  const W = 1080;
  const H = 1920;
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  await document.fonts?.ready;
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#3a1f17");
  g.addColorStop(0.55, "#1f1726");
  g.addColorStop(1, "#120f14");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(880, 260, 0, 880, 260, 700);
  glow.addColorStop(0, "rgba(255,122,61,0.45)");
  glow.addColorStop(1, "rgba(255,122,61,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);
  const disp = '"Bricolage Grotesque", Figtree, sans-serif';
  const body = "Figtree, system-ui, sans-serif";
  // logo
  c.fillStyle = "#ff7a3d";
  [0.4, 1, 0.7, 0.45].forEach((h, i) =>
    c.fillRect(90 + i * 22, 150 - 60 * h, 14, 60 * h),
  );
  c.fillStyle = "#f4ede4";
  c.font = `800 64px ${disp}`;
  c.fillText("Tını", 200, 150);
  c.font = `800 150px ${disp}`;
  c.fillText(String(Y.y), 84, 330);
  // top artist photo
  const a0 = Y.artists[0];
  const im = a0 && (await loadImg(img[a0.n]));
  if (im) {
    c.save();
    c.beginPath();
    c.arc(820, 300, 170, 0, Math.PI * 2);
    c.clip();
    c.drawImage(im, 650, 130, 340, 340);
    c.restore();
  }
  // minutes
  c.fillStyle = "#ffb26b";
  c.font = `700 34px ${body}`;
  c.fillText(yt ? "DAKİKA (TAHMİNİ)" : "DAKİKA", 90, 470);
  c.fillStyle = "#f4ede4";
  c.font = `800 120px ${disp}`;
  c.fillText(fmt.format(mins(Y.ms)), 84, 590);
  const col = (x, title, rows) => {
    c.fillStyle = "#ffb26b";
    c.font = `700 34px ${body}`;
    c.fillText(title, x, 720);
    rows.forEach((r, i) => {
      const y = 800 + i * 96;
      c.fillStyle = "#8a7f8e";
      c.font = `800 44px ${disp}`;
      c.fillText(String(i + 1), x, y);
      c.fillStyle = "#f4ede4";
      c.font = `700 44px ${body}`;
      c.fillText(fit(c, r[0], 400), x + 50, y);
      if (r[1]) {
        c.fillStyle = "#b4a9b8";
        c.font = `500 30px ${body}`;
        c.fillText(fit(c, r[1], 400), x + 50, y + 38);
      }
    });
  };
  col(
    90,
    "SANATÇILAR",
    Y.artists.slice(0, 5).map((a) => [a.n]),
  );
  col(
    570,
    "ŞARKILAR",
    Y.tracks.slice(0, 5).map((t) => [t.s, t.a]),
  );
  const p = persona(Y.hours);
  c.fillStyle = "#ffb26b";
  c.font = `700 34px ${body}`;
  c.fillText("DİNLEYİCİ TİPİ", 90, 1380);
  c.fillStyle = "#f4ede4";
  c.font = `800 96px ${disp}`;
  c.fillText(p.ad, 84, 1490);
  if (!Y.firstYear && Y.nNew) {
    c.fillStyle = "#ffb26b";
    c.font = `700 34px ${body}`;
    c.fillText("YENİ SANATÇI", 640, 1380);
    c.fillStyle = "#f4ede4";
    c.font = `800 96px ${disp}`;
    c.fillText(fmt.format(Y.nNew), 634, 1490);
  }
  c.fillStyle = "#8a7f8e";
  c.font = `500 32px ${body}`;
  c.fillText(
    `Kendi ${yt ? "YouTube Music" : "Spotify"} verimden · ` + location.host,
    90,
    1800,
  );
}

// ---------- view ----------
export async function yearView({ view, profile, api, year, toast }) {
  const years = yearsOf(profile);
  if (!profile.yillar)
    return (view.innerHTML = `<div class="empty"><h2>Yıl özeti için verini yeniden yükle</h2><p>Bu özellik yeni; dosyanı bir kez daha yüklemen yeterli.</p><a class="btn pri" href="#/profil">Yükle</a></div>`);
  if (!years.length)
    return (view.innerHTML = `<div class="empty"><h2>Yıl özeti için dinleme geçmişi gerekir</h2><p>Spotify'dan ya da Google Takeout'tan (YouTube Music) gelen ZIP'i yükleyince burada olur.</p><a class="btn pri" href="#/profil">Yükle</a></div>`);
  const y = years.includes(+year) ? +year : years[0];
  const Y = profile.yillar[y];
  const names = [
    ...new Set([...Y.artists.slice(0, 5), ...Y.wrap.artists].map((a) => a.n)),
  ];
  const img = await images(api, names);
  const cut = `${WRAP_END.d} ${MONTHS[WRAP_END.m]}`;
  const thisYear = y === new Date().getFullYear();
  const W = Y.wrap;
  const yt = profile.kind === "youtube";
  const rec = yt ? "YouTube Music Recap" : "Spotify Wrapped";
  const recShort = yt ? "Recap" : "Wrapped";
  view.innerHTML = `<section class="lhead"><span class="tag">Yıl özeti</span><h1>${y}</h1>
      <p class="sub">${fmt.format(mins(Y.ms))} dakika · ${fmt.format(Y.p)} şarkı · ${fmt.format(Y.nArtists)} sanatçı</p>
      ${years.length > 1 ? `<div class="chips" style="margin-top:14px">${years.map((x) => `<a class="chip${x === y ? " on" : ""}" href="#/ozet/${x}">${x}</a>`).join("")}</div>` : ""}
      <div class="row-btns" style="margin-top:18px"><a class="btn pri" href="#/ozet/${y}/paylas">Instagram'da paylaş</a><button class="btn" id="story">Hikâyeyi oynat</button><button class="btn" id="card">Özet kartı</button></div></section>
    <section class="sec"><h2 style="margin-bottom:6px">${recShort} ile karşılaştır</h2>
      <p class="small" style="margin:0 0 14px">${rec} yılın tamamını değil, yaklaşık 1 Ocak – ${cut} arasını sayar (kesin tarihini açıklamaz). Soldaki sütun o döneme göre tahminimiz; ${yt ? "Recap'teki" : "Wrapped'taki"} sayılarla yan yana koy.</p>
      <div class="cmp">
        <div class="cmp-col"><h3>1 Ocak – ${cut}</h3><p class="cmp-big">${fmt.format(mins(W.ms))} <small>dk</small></p>
          <ol>${W.artists.map((a) => `<li>${esc(a.n)}</li>`).join("")}</ol>
          <ol>${W.tracks.map((t) => `<li>${esc(t.s)} <span class="small">· ${esc(t.a)}</span></li>`).join("")}</ol></div>
        <div class="cmp-col"><h3>Yılın tamamı${thisYear ? " (şimdiye kadar)" : ""}</h3><p class="cmp-big">${fmt.format(mins(Y.ms))} <small>dk</small></p>
          <ol>${Y.artists
            .slice(0, 5)
            .map((a) => `<li>${esc(a.n)}</li>`)
            .join("")}</ol>
          <ol>${Y.tracks
            .slice(0, 5)
            .map(
              (t) =>
                `<li>${esc(t.s)} <span class="small">· ${esc(t.a)}</span></li>`,
            )
            .join("")}</ol></div>
      </div>
      <p class="small">${
        yt
          ? "Farklar olabilir: YouTube dinleme süresini kaydetmez, biz her çalmayı ortalama 3,5 dakika sayıyoruz; sıralama çalma sayısına göre doğru, dakikalar tahminî."
          : 'Farklar olabilir: Spotify\'ın neyi "dinleme" saydığı bilinmiyor; biz 30 saniyeden kısa çalmaları ve atlananları şarkı sayısına katmıyoruz, dakikaya katıyoruz.'
      } Verin ${new Date(profile.to).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} tarihinde bitiyor.</p>
    </section>
    `;
  // Outside main, so it covers the header, the player and the dock.
  document.getElementById("st")?.remove();
  const st = document.createElement("div");
  st.className = "story";
  st.id = "st";
  st.hidden = true;
  document.body.appendChild(st);
  addEventListener(
    "hashchange",
    () => {
      st.remove();
      document.body.classList.remove("storying");
    },
    { once: true },
  );
  const S = slides(Y, img, yt);
  let i = 0;
  let timer = 0;
  const close = () => {
    clearTimeout(timer);
    st.hidden = true;
    document.body.classList.remove("storying");
  };
  const show = async (k) => {
    clearTimeout(timer);
    if (k < 0) k = 0;
    if (k >= S.length) return close();
    i = k;
    const s = S[i];
    st.style.setProperty("--c", s.c);
    st.innerHTML = `<div class="st-prog">${S.map((_, j) => `<i class="${j < i ? "done" : j === i ? "now" : ""}"></i>`).join("")}</div>
      <button class="st-x" aria-label="Kapat">✕</button>
      <div class="st-body">${s.h}</div>
      ${s.card ? `<div class="st-act"><button class="btn pri" data-share>Paylaş</button><button class="btn" data-dl>İndir</button></div>` : ""}`;
    if (s.card) await drawCard($("canvas", st), Y, img, yt);
    else timer = setTimeout(() => show(i + 1), 6000);
  };
  st.onclick = async (e) => {
    if (e.target.closest(".st-x")) return close();
    if (e.target.closest("[data-share]")) return share();
    if (e.target.closest("[data-dl]")) return download();
    if (e.target.closest(".st-act")) return;
    show(e.clientX < innerWidth * 0.33 ? i - 1 : i + 1);
  };
  const open = () => {
    st.hidden = false;
    document.body.classList.add("storying");
    show(0);
  };
  const blob = async () => {
    const cv = document.createElement("canvas");
    await drawCard(cv, Y, img, yt);
    return new Promise((r) => cv.toBlob(r, "image/png"));
  };
  const download = async () => {
    const b = await blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `tini-${y}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  const share = async () => {
    const b = await blob();
    const file = new File([b], `tini-${y}.png`, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `Tını ${y}`,
          text: `${y} müzik özetim`,
        });
      } catch {}
    } else {
      download();
      toast("Kart indirildi; galeriden paylaşabilirsin.");
    }
  };
  $("#story", view).onclick = open;
  $("#card", view).onclick = () => {
    open();
    show(S.length - 1);
  };
}
