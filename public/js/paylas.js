// Year in review as Instagram stories: pick the cards you want (many show what Wrapped does not),
// then share them all at once (phone share sheet: "save images" -> Instagram story, pick several)
// or download them (a ZIP on desktop).
// One 1080x1920 canvas is reused for every card (iOS caps canvas memory); the thumbnails are
// copies of it. Picked cards are rendered ahead of the tap, because Safari opens the share sheet
// only right after a tap.

import { drawCard, persona } from "./yilozet.js";

const W = 1080;
const H = 1920;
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
const MON3 = [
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
const WEEK = [
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
  "Pazar",
];
const fmt = new Intl.NumberFormat("tr-TR");
const mins = (ms) => Math.round(ms / 60000);
const pct = (x) => "%" + Math.round(x * 100);
const DISP = '"Bricolage Grotesque", Figtree, sans-serif';
const BODY = "Figtree, system-ui, sans-serif";
const dayName = (d) => {
  const [, m, g] = d.split("-").map(Number);
  return `${g} ${MONTHS[m - 1]}`;
};
const dateOf = (t) => {
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

// ---------- drawing ----------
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
function lines(c, text, maxW, maxLines) {
  const words = String(text).split(/\s+/);
  const out = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (c.measureText(t).width <= maxW || !cur) cur = t;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > maxLines) {
    out.length = maxLines;
    let last = out[maxLines - 1];
    while (c.measureText(last + "…").width > maxW && last.length > 1)
      last = last.slice(0, -1);
    out[maxLines - 1] = last.trimEnd() + "…";
  }
  return out.map((l) => {
    let t = l;
    while (c.measureText(t).width > maxW && t.length > 1)
      t = t.slice(0, -2) + "…";
    return t;
  });
}
// Big text that shrinks until it fits in maxLines.
function title(c, text, x, y, maxW, size, maxLines = 3, color = "#f4ede4") {
  let s = size;
  let L;
  for (;;) {
    c.font = `800 ${s}px ${DISP}`;
    L = lines(c, text, maxW, 99);
    if (L.length <= maxLines || s <= 54) break;
    s -= 6;
  }
  L = lines(c, text, maxW, maxLines);
  c.fillStyle = color;
  L.forEach((l, i) => c.fillText(l, x, y + i * s * 1.02));
  return y + (L.length - 1) * s * 1.02;
}
function text(c, t, x, y, size, color = "#b4a9b8", weight = 500, maxW = 900) {
  c.font = `${weight} ${size}px ${BODY}`;
  c.fillStyle = color;
  const L = lines(c, t, maxW, 3);
  L.forEach((l, i) => c.fillText(l, x, y + i * size * 1.3));
  return y + (L.length - 1) * size * 1.3;
}
function frame(c, Y, color, kicker, yt) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#1d1620");
  g.addColorStop(1, "#0f0c11");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(860, 300, 0, 860, 300, 900);
  glow.addColorStop(0, color + "88");
  glow.addColorStop(1, color + "00");
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);
  // logo
  c.fillStyle = "#ff7a3d";
  [0.4, 1, 0.7, 0.45].forEach((h, i) =>
    c.fillRect(90 + i * 20, 190 - 54 * h, 13, 54 * h),
  );
  c.fillStyle = "#f4ede4";
  c.font = `800 56px ${DISP}`;
  c.fillText(`Tını ${Y.y}`, 190, 190);
  c.fillStyle = color;
  c.font = `800 38px ${BODY}`;
  c.fillText(kicker.toLocaleUpperCase("tr"), 90, 470);
  c.fillStyle = "#8a7f8e";
  c.font = `500 30px ${BODY}`;
  c.fillText(
    `kendi ${yt ? "YouTube Music" : "Spotify"} verimden · ${location.host}`,
    90,
    H - 110,
  );
}
async function photo(c, src, x, y, r) {
  const im = await loadImg(src);
  c.save();
  c.beginPath();
  c.arc(x + r, y + r, r, 0, Math.PI * 2);
  c.closePath();
  if (im) {
    c.clip();
    c.drawImage(im, x, y, r * 2, r * 2);
  } else {
    c.fillStyle = "#2a2430";
    c.fill();
  }
  c.restore();
}
function bars(c, values, x, y, w, h, color, labels) {
  const max = Math.max(1, ...values);
  const gap = 8;
  const bw = (w - gap * (values.length - 1)) / values.length;
  values.forEach((v, i) => {
    const bh = Math.max(4, (h * v) / max);
    c.fillStyle = v === max ? color : color + "77";
    c.beginPath();
    c.roundRect(x + i * (bw + gap), y + h - bh, bw, bh, [8, 8, 0, 0]);
    c.fill();
    if (labels && labels[i]) {
      c.fillStyle = "#8a7f8e";
      c.font = `600 26px ${BODY}`;
      const tw = c.measureText(labels[i]).width;
      c.fillText(labels[i], x + i * (bw + gap) + bw / 2 - tw / 2, y + h + 44);
    }
  });
}

// The persona's line in the first person (the card is posted by the listener).
const BEN = {
  Sabahçı: "Güne müzikle başlıyorum.",
  Gündüzcü: "En çok gün ortasında dinliyorum.",
  Akşamcı: "Gün bitince kulaklıklar takılıyor.",
  "Gece kuşu": "Şehir uyurken ben dinliyorum.",
};

// ---------- the cards ----------
// wrapped: false = Wrapped does not show this.
export const CARDS = [
  {
    id: "dakika",
    ad: "Toplam dakika",
    wrapped: true,
    ok: (Y) => Y.ms > 0,
    async draw(c, Y, img, yt) {
      frame(c, Y, "#b48cff", "Bu yıl", yt);
      c.fillStyle = "#f4ede4";
      c.font = `800 230px ${DISP}`;
      c.fillText(fmt.format(mins(Y.ms)), 80, 760);
      c.font = `700 64px ${DISP}`;
      c.fillText(yt ? "dakika (tahminî)" : "dakika dinledim", 90, 860);
      text(
        c,
        `${
          Y.ms >= 86400000
            ? `${fmt.format(Math.round(Y.ms / 86400000))} tam gün eder.`
            : `${fmt.format(Math.round(Y.ms / 3600000))} saat eder.`
        } ${Y.days} gün müziksiz geçmedi.`,
        90,
        1000,
        46,
        "#b4a9b8",
        500,
        880,
      );
      text(
        c,
        `${fmt.format(Y.nArtists)} sanatçı · ${fmt.format(Y.nTracks)} şarkı`,
        90,
        1180,
        46,
        "#f4ede4",
        700,
      );
    },
  },
  {
    id: "sanatci",
    ad: "Yılın sanatçısı",
    wrapped: true,
    ok: (Y) => Y.artists.length > 0,
    async draw(c, Y, img, yt) {
      const a = Y.artists[0];
      frame(c, Y, "#ff5fa2", "Yılın sanatçısı", yt);
      await photo(c, img[a.n], 90, 540, 300);
      const y = title(c, a.n, 90, 1290, 900, 120, 2);
      text(
        c,
        `${fmt.format(mins(a.ms))} dakika · ${fmt.format(a.p)} kez`,
        90,
        y + 100,
        46,
        "#b4a9b8",
      );
      if (Y.ek && Y.ek.pay)
        text(
          c,
          `Toplam dinlememdeki payı: ${pct(Y.ek.pay.oran)}`,
          90,
          y + 170,
          46,
          "#f4ede4",
          700,
        );
    },
  },
  {
    id: "top5a",
    ad: "İlk 5 sanatçı",
    wrapped: true,
    ok: (Y) => Y.artists.length >= 3,
    async draw(c, Y, img, yt) {
      frame(c, Y, "#7fc8a9", "En çok dinlediğim sanatçılar", yt);
      let y = 560;
      for (const [i, a] of Y.artists.slice(0, 5).entries()) {
        await photo(c, img[a.n], 90, y, 80);
        c.fillStyle = "#7fc8a9";
        c.font = `800 60px ${DISP}`;
        c.fillText(String(i + 1), 290, y + 104);
        c.font = `800 62px ${DISP}`;
        c.fillStyle = "#f4ede4";
        c.fillText(lines(c, a.n, 620, 1)[0], 360, y + 92);
        text(c, `${fmt.format(mins(a.ms))} dk`, 362, y + 146, 36);
        y += 220;
      }
    },
  },
  {
    id: "top5s",
    ad: "İlk 5 şarkı",
    wrapped: true,
    ok: (Y) => Y.tracks.length >= 3,
    async draw(c, Y, img, yt) {
      frame(c, Y, "#8aa1ff", "En çok dinlediğim şarkılar", yt);
      let y = 620;
      Y.tracks.slice(0, 5).forEach((t, i) => {
        c.fillStyle = "#8aa1ff";
        c.font = `800 90px ${DISP}`;
        c.fillText(String(i + 1), 90, y + 20);
        c.fillStyle = "#f4ede4";
        c.font = `800 58px ${DISP}`;
        c.fillText(lines(c, t.s, 760, 1)[0], 200, y);
        text(c, `${t.a} · ${t.p} kez`, 202, y + 58, 38, "#b4a9b8", 500, 760);
        y += 210;
      });
    },
  },
  {
    id: "ilk",
    ad: "Yılın ilk şarkısı",
    wrapped: false,
    ok: (Y) => !!(Y.ek && Y.ek.ilk),
    async draw(c, Y, img, yt) {
      const f = Y.ek.ilk;
      const d = new Date(f.t);
      frame(c, Y, "#e5c35c", "Yılın ilk şarkısı", yt);
      text(
        c,
        `${dateOf(f.t)}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
        90,
        600,
        54,
        "#f4ede4",
        700,
      );
      const y = title(c, f.s, 90, 860, 900, 130, 3);
      text(c, f.a, 92, y + 110, 54, "#b4a9b8", 600);
      text(c, "Yılı bununla açtım.", 92, y + 260, 46, "#e5c35c", 700);
    },
  },
  {
    id: "tekrar",
    ad: "Bir günde en çok tekrar",
    wrapped: false,
    ok: (Y) => !!(Y.ek && Y.ek.tekrar),
    async draw(c, Y, img, yt) {
      const r = Y.ek.tekrar;
      frame(c, Y, "#ff6b3d", "Bir günde", yt);
      c.fillStyle = "#f4ede4";
      c.font = `800 300px ${DISP}`;
      c.fillText(String(r.n), 80, 820);
      c.font = `700 70px ${DISP}`;
      c.fillText("kez çaldım", 90, 920);
      const y = title(c, r.s, 90, 1120, 900, 96, 2);
      text(c, `${r.a} · ${dayName(r.d)}`, 92, y + 90, 46, "#b4a9b8", 600);
    },
  },
  {
    id: "seri",
    ad: "En uzun seri",
    wrapped: false,
    ok: (Y) => !!(Y.ek && Y.ek.seri),
    async draw(c, Y, img, yt) {
      const s = Y.ek.seri;
      frame(c, Y, "#7fc8a9", "En uzun serim", yt);
      c.fillStyle = "#f4ede4";
      c.font = `800 300px ${DISP}`;
      c.fillText(String(s.n), 80, 820);
      c.font = `700 70px ${DISP}`;
      c.fillText("gün aralıksız", 90, 920);
      text(
        c,
        `${dateOf(s.from)} – ${dateOf(s.to)}`,
        92,
        1060,
        52,
        "#b4a9b8",
        600,
      );
      text(c, "Tek bir gün bile boş geçmedi.", 92, 1160, 46, "#7fc8a9", 700);
    },
  },
  {
    id: "sadik",
    ad: "En sadık olduğum sanatçı",
    wrapped: false,
    ok: (Y) => !!(Y.ek && Y.ek.sadik && Y.ek.sadik.ay >= 3),
    async draw(c, Y, img, yt) {
      const s = Y.ek.sadik;
      frame(c, Y, "#ffb26b", "En sadık olduğum", yt);
      await photo(c, img[s.n], 90, 560, 230);
      const y = title(c, s.n, 90, 1180, 900, 110, 2);
      text(
        c,
        `Yılın ${s.ay} ayında dinledim.`,
        92,
        y + 100,
        52,
        "#f4ede4",
        700,
      );
      c.fillStyle = "#ffb26b";
      for (let i = 0; i < 12; i++) {
        c.globalAlpha = i < s.ay ? 1 : 0.2;
        c.beginPath();
        c.roundRect(92 + i * 72, y + 180, 56, 56, 12);
        c.fill();
      }
      c.globalAlpha = 1;
    },
  },
  {
    id: "saat",
    ad: "Dinleme saatlerim",
    wrapped: false,
    ok: (Y) => Y.p > 0,
    async draw(c, Y, img, yt) {
      const p = persona(Y.hours);
      frame(c, Y, "#b48cff", "Ben bir", yt);
      title(c, p.ad, 90, 680, 900, 150, 1);
      text(c, BEN[p.ad] || "", 92, 790, 46, "#b4a9b8", 500, 880);
      bars(
        c,
        Y.hours,
        90,
        980,
        900,
        380,
        "#b48cff",
        Y.hours.map((_, i) => (i % 6 === 0 ? String(i).padStart(2, "0") : "")),
      );
      text(
        c,
        `En yoğun saat ${String(p.saat).padStart(2, "0")}:00`,
        92,
        1500,
        48,
        "#f4ede4",
        700,
      );
      if (Y.ek)
        text(
          c,
          `Gece 00–05 arası: ${pct(Y.ek.gece)}`,
          92,
          1570,
          44,
          "#b4a9b8",
          600,
        );
    },
  },
  {
    id: "aylar",
    ad: "Aylar ve günler",
    wrapped: false,
    ok: (Y) => Y.ms > 0,
    async draw(c, Y, img, yt) {
      const top = Y.months.indexOf(Math.max(...Y.months));
      frame(c, Y, "#e5c35c", "En yoğun ayım", yt);
      title(c, MONTHS[top], 90, 680, 900, 170, 1);
      bars(c, Y.months, 90, 860, 900, 420, "#e5c35c", MON3);
      if (Y.ek)
        text(
          c,
          `En çok ${WEEK[Y.ek.gun]} günleri dinliyorum.`,
          92,
          1460,
          48,
          "#f4ede4",
          700,
        );
    },
  },
  {
    id: "gun",
    ad: "En yoğun günüm",
    wrapped: false,
    ok: (Y) => !!Y.topDay,
    async draw(c, Y, img, yt) {
      frame(c, Y, "#ff5fa2", "En yoğun günüm", yt);
      title(c, dayName(Y.topDay.d), 90, 720, 900, 170, 1);
      c.fillStyle = "#f4ede4";
      c.font = `800 200px ${DISP}`;
      c.fillText(fmt.format(mins(Y.topDay.ms)), 80, 1040);
      c.font = `700 64px ${DISP}`;
      c.fillText("dakika, tek günde", 90, 1140);
      text(
        c,
        `Yani ${fmt.format(Math.round((Y.topDay.ms / 3600000) * 10) / 10)} saat müzik.`,
        92,
        1270,
        46,
        "#b4a9b8",
        500,
      );
    },
  },
  {
    id: "kesif",
    ad: "Keşiflerim",
    wrapped: false,
    ok: (Y) => !Y.firstYear && Y.nNew > 0,
    async draw(c, Y, img, yt) {
      frame(c, Y, "#7fc8a9", "Bu yıl keşfettiğim", yt);
      c.fillStyle = "#f4ede4";
      c.font = `800 300px ${DISP}`;
      c.fillText(fmt.format(Y.nNew), 80, 820);
      c.font = `700 70px ${DISP}`;
      c.fillText("yeni sanatçı", 90, 920);
      text(c, "En çok tutunanlar:", 92, 1080, 44, "#b4a9b8", 600);
      Y.newTop
        .slice(0, 3)
        .forEach((a, i) =>
          text(c, `${i + 1}. ${a.n}`, 92, 1170 + i * 90, 58, "#f4ede4", 800),
        );
    },
  },
  {
    id: "atla",
    ad: "En çok atladığım şarkı",
    wrapped: false,
    ok: (Y, yt) => !yt && !!(Y.ek && Y.ek.atla),
    async draw(c, Y, img, yt) {
      const a = Y.ek.atla;
      frame(c, Y, "#8aa1ff", "En çok atladığım şarkı", yt);
      const y = title(c, a.s, 90, 680, 900, 120, 3);
      text(c, a.a, 92, y + 100, 52, "#b4a9b8", 600);
      c.fillStyle = "#f4ede4";
      c.font = `800 200px ${DISP}`;
      c.fillText(String(a.n), 80, y + 400);
      c.font = `700 60px ${DISP}`;
      c.fillText("kez geçtim", 90, y + 490);
      text(
        c,
        `Atlama oranım: ${pct(Y.ek.atlaOran)}`,
        92,
        y + 620,
        46,
        "#8aa1ff",
        700,
      );
    },
  },
  {
    id: "ozet",
    ad: "Özet kartı",
    wrapped: true,
    ok: (Y) => Y.artists.length > 0,
    async draw(c, Y, img, yt) {
      await drawCard(c.canvas, Y, img, yt);
    },
  },
];
const DEFAULT = ["dakika", "sanatci", "ilk", "tekrar", "seri", "sadik", "ozet"];

// ---------- zip (stored, for desktop downloads) ----------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (u8) => {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
export async function zipFiles(files) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let off = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.arrayBuffer());
    const name = enc.encode(f.name);
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x800, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    parts.push(lh.buffer, name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x800, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, off, true);
    central.push(ch.buffer, name);
    off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, b) => a + b.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end.buffer], {
    type: "application/zip",
  });
}

// ---------- the view ----------
async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load(`800 100px "Bricolage Grotesque"`),
      document.fonts.load(`700 40px "Bricolage Grotesque"`),
      document.fonts.load(`500 40px Figtree`),
      document.fonts.load(`600 40px Figtree`),
      document.fonts.load(`700 40px Figtree`),
      document.fonts.load(`800 40px Figtree`),
    ]);
  } catch {}
}

export async function shareView({ view, profile, api, year, toast }) {
  const Y = profile.yillar && profile.yillar[year];
  if (!Y) return (location.hash = "#/ozet");
  const yt = profile.kind === "youtube";
  const cards = CARDS.filter((k) => k.ok(Y, yt));
  const KEY = "tini-hikaye-secim";
  let picked;
  try {
    picked = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  if (!Array.isArray(picked)) picked = DEFAULT;
  picked = picked.filter((id) => cards.some((k) => k.id === id));
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(picked));
    } catch {}
  };

  view.innerHTML = `<section class="lhead"><span class="tag">Yıl özeti · ${Y.y}</span><h1>Hikâyelerini seç</h1>
      <p class="sub">İstediklerine dokun, hepsini birden paylaş. <b class="nw-tag">Wrapped'ta yok</b> yazanları Spotify göstermiyor.</p>
      ${Y.ek ? "" : `<div class="note">Yeni kartlar (yılın ilk şarkısı, seri, tekrar…) için verini bir kez daha yükle. <a href="#/profil" style="color:var(--acc2);font-weight:700">Yükle</a></div>`}
      <div class="row-btns" style="margin-top:14px"><button class="btn" id="hepsi">Hepsini seç</button><a class="btn" href="#/ozet/${Y.y}">Özete dön</a></div>
    </section>
    <div class="stories" id="stories">${cards
      .map(
        (
          k,
        ) => `<button class="story-pick${picked.includes(k.id) ? " on" : ""}" data-id="${k.id}" aria-pressed="${picked.includes(k.id)}">
        <canvas width="270" height="480" aria-hidden="true"></canvas>
        <span class="sp-ad">${esc(k.ad)}</span>${k.wrapped ? "" : '<span class="nw-tag">Wrapped\'ta yok</span>'}</button>`,
      )
      .join("")}</div>
    <details class="how" style="margin-top:18px"><summary>Instagram hikâyesine nasıl atılır?</summary>
      <ol><li><b>Paylaş</b>'a bas, açılan menüde <b>Resimleri kaydet</b>'i seç (iPhone) ya da Instagram'ı seç (Android).</li>
      <li>Instagram'da hikâye ekle → galeriden <b>birden fazla seç</b>; her kart ayrı bir hikâye olur.</li>
      <li>Bilgisayarda <b>İndir</b> hepsini tek ZIP olarak verir.</li></ol></details>
    <div class="picked share-bar"><span><b id="pn">${picked.length}</b> kart</span>
      <span class="row-btns"><button class="btn" id="indir" disabled>İndir</button><button class="btn pri" id="paylas" disabled>Hazırlanıyor…</button></span></div>`;

  const names = [
    ...new Set(
      [
        ...Y.artists.slice(0, 5).map((a) => a.n),
        Y.ek && Y.ek.sadik ? Y.ek.sadik.n : null,
      ].filter(Boolean),
    ),
  ];
  const img = {};
  await Promise.all(
    names.map(async (n) => {
      const r = await api.sanatci(n).catch(() => null);
      img[n] = (r && r.img) || "";
    }),
  );
  await fontsReady();

  // One big canvas for everything.
  const big = document.createElement("canvas");
  big.width = W;
  big.height = H;
  const bc = big.getContext("2d");
  let busy = Promise.resolve();
  const render = (k) =>
    (busy = busy.then(async () => {
      bc.setTransform(1, 0, 0, 1, 0, 0);
      bc.clearRect(0, 0, W, H);
      big.width = W; // drawCard resizes; keep the size
      big.height = H;
      await k.draw(bc, Y, img, yt);
    }));
  const files = new Map(); // id -> File, rendered ahead of the tap
  const fileOf = (k) =>
    render(k).then(
      () =>
        new Promise((res) =>
          big.toBlob((b) => {
            const i = cards.indexOf(k) + 1;
            res(
              new File(
                [b],
                `tini-${Y.y}-${String(i).padStart(2, "0")}-${k.id}.png`,
                { type: "image/png" },
              ),
            );
          }, "image/png"),
        ),
    );

  // Thumbnails, one after the other.
  for (const el of view.querySelectorAll(".story-pick")) {
    if (!el.isConnected) return;
    const k = cards.find((x) => x.id === el.dataset.id);
    await render(k);
    el.querySelector("canvas").getContext("2d").drawImage(big, 0, 0, 270, 480);
    if (picked.includes(k.id) && !files.has(k.id))
      files.set(k.id, await fileOf(k));
  }

  const btnShare = view.querySelector("#paylas");
  const btnDl = view.querySelector("#indir");
  const refresh = () => {
    view.querySelector("#pn").textContent = picked.length;
    const ready = picked.every((id) => files.has(id));
    btnShare.disabled = btnDl.disabled = !picked.length || !ready;
    btnShare.textContent = ready ? "Paylaş" : "Hazırlanıyor…";
  };
  const prepare = async () => {
    refresh();
    for (const id of picked)
      if (!files.has(id)) {
        files.set(id, await fileOf(cards.find((k) => k.id === id)));
        refresh();
      }
    refresh();
  };
  refresh();

  view.querySelector("#stories").onclick = (e) => {
    const b = e.target.closest(".story-pick");
    if (!b) return;
    const id = b.dataset.id;
    const on = !picked.includes(id);
    if (on) picked.push(id);
    else picked = picked.filter((x) => x !== id);
    picked.sort(
      (a, c) =>
        cards.findIndex((k) => k.id === a) - cards.findIndex((k) => k.id === c),
    );
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
    save();
    prepare();
  };
  view.querySelector("#hepsi").onclick = () => {
    picked = cards.map((k) => k.id);
    view
      .querySelectorAll(".story-pick")
      .forEach(
        (b) => (b.classList.add("on"), b.setAttribute("aria-pressed", "true")),
      );
    save();
    prepare();
  };
  const list = () => picked.map((id) => files.get(id)).filter(Boolean);
  const download = async () => {
    const fs = list();
    const blob = fs.length === 1 ? fs[0] : await zipFiles(fs);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fs.length === 1 ? fs[0].name : `tini-${Y.y}-hikayeler.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  btnDl.onclick = download;
  btnShare.onclick = async () => {
    const fs = list();
    if (navigator.canShare && navigator.canShare({ files: fs })) {
      try {
        await navigator.share({ files: fs, title: `Tını ${Y.y}` });
      } catch (e) {
        if (e && e.name !== "AbortError") toast("Paylaşılamadı; İndir'i dene.");
      }
    } else {
      await download();
      toast(fs.length > 1 ? "Kartlar ZIP olarak indi." : "Kart indi.");
    }
  };
}
