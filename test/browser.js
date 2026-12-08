// End-to-end in headless Chrome against tools/dev-server.js (mock music data).
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function browser(root, ok, zipBuf, ytZip) {
  let fails = 0;
  const check = (c, n) => {
    ok(c, n);
    if (!c) fails++;
  };
  // `npm i -D puppeteer-core`; on the author's PC it comes from a sibling project.
  let puppeteer;
  try {
    puppeteer = createRequire(path.join(root, "package.json"))(
      "puppeteer-core",
    );
  } catch {
    puppeteer = createRequire(
      path.join(root, "..", "tengri-alplari", "package.json"),
    )("puppeteer-core");
  }
  const chrome = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ].find((p) => fs.existsSync(p));
  const shots = path.join(root, "test", "shots");
  fs.mkdirSync(shots, { recursive: true });
  const zipPath = path.join(shots, "my_spotify_data.zip");
  fs.writeFileSync(zipPath, zipBuf);

  const port = 8793;
  const srv = spawn(
    process.execPath,
    [path.join(root, "tools/dev-server.js"), String(port)],
    {
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  await new Promise((r) => srv.stdout.once("data", r));
  const b = await puppeteer.launch({
    executablePath: chrome,
    headless: "new",
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
  });
  const errors = [];
  const base = `http://localhost:${port}/`;
  try {
    const page = await b.newPage();
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on(
      "console",
      (m) =>
        m.type() === "error" &&
        !/Failed to load resource|ERR_|mock\.mp3/.test(m.text()) &&
        errors.push("console: " + m.text()),
    );
    await page.setViewport({
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    await page.goto(base, { waitUntil: "networkidle0" });
    check(!!(await page.$(".drop input[type=file]")), "intro: upload box");
    check(
      (await page.$$('[data-steps="sp"] li')).length === 4,
      "intro: four steps to get the data",
    );
    for (const w of [1655, 390]) {
      await page.setViewport({ width: w, height: 800 });
      const box = await page.evaluate(() => {
        const d = document.querySelector(".drop").getBoundingClientRect();
        const t = document.querySelector(".drop .big").getBoundingClientRect();
        return (
          t.left >= d.left &&
          t.right <= d.right &&
          t.top >= d.top &&
          t.bottom <= d.bottom &&
          d.height > 120
        );
      });
      check(box, "intro: upload box wraps its text at " + w);
    }
    await page.setViewport({
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    await page.screenshot({
      path: path.join(shots, "01-intro.png"),
      fullPage: true,
    });

    // A wrong file gives a clear error.
    const bad = path.join(shots, "bos.json");
    fs.writeFileSync(bad, JSON.stringify({ username: "x" }));
    await (await page.$(".drop input")).uploadFile(bad);
    await page.waitForSelector(".err:not([hidden])", { timeout: 10000 });
    check(
      /bulamadım/.test(await page.$eval(".err", (e) => e.textContent)),
      "upload: wrong file explained",
    );

    const t0 = Date.now();
    await (await page.$(".drop input")).uploadFile(zipPath);
    await page.waitForSelector(".week", { timeout: 60000 });
    const buildMs = await page.evaluate(() => window.__tiniMs);
    check(
      true,
      `upload: home built (${Date.now() - t0} ms, graph ${buildMs} ms)`,
    );
    await sleep(400);
    check((await page.$$(".mosaic img")).length === 4, "home: week mosaic");
    check((await page.$$(".mood")).length === 6, "home: six moods");
    check(
      (await page.$$(".rail .acard")).length >= 10,
      "home: new artists rail",
    );
    check((await page.$$("#fg .tr")).length >= 1, "home: forgotten favourites");
    check((await page.$$(".chips .chip")).length >= 3, "home: genres");
    await page.screenshot({
      path: path.join(shots, "02-home.png"),
      fullPage: true,
    });

    // Week list
    await page.goto(base + "#/hafta");
    await page.waitForSelector(".tracks .tr");
    const wk = await page.$$eval(".tracks .tr", (e) => e.length);
    check(wk === 20, "week: 20 songs (" + wk + ")");
    check(
      (await page.$$(".tracks .new")).length === 20,
      "week: all marked new",
    );
    await page.screenshot({ path: path.join(shots, "03-week.png") });

    // Play: the player shows.
    await page.click(".tr .cover");
    await page.waitForSelector("#player:not([hidden])");
    check(
      (await page.$eval(".pl-t", (e) => e.textContent)).length > 0,
      "player: shows the song",
    );
    await page.screenshot({ path: path.join(shots, "04-player.png") });

    // Like a song -> it is in Beğendiklerim.
    const likedTitle = await page.$eval(".tr .tr-t", (e) =>
      e.textContent.replace("YENİ", ""),
    );
    await page.click(".tr [data-like]");
    await page.goto(base + "#/begendim");
    await page.waitForSelector(".tracks .tr");
    check(
      (await page.$eval(".tr .tr-t", (e) => e.textContent)) === likedTitle,
      "like: song in Beğendiklerim",
    );

    // Moods
    for (const k of ["enerjik", "sakin", "huzunlu", "odak", "parti", "gece"]) {
      await page.goto(base + "#/mod/" + k);
      await page.waitForSelector(".lhead h1");
      await sleep(150);
      const n = await page.$$eval(".tracks .tr", (e) => e.length);
      const nNew = await page.$$eval(".tracks .new", (e) => e.length);
      check(n === 0 || nNew / n >= 0.3, `mood ${k}: ${n} songs, ${nNew} new`);
    }
    await page.goto(base + "#/mod/sakin");
    await page
      .waitForSelector(".tracks .tr", { timeout: 20000 })
      .catch(() => {});
    await page.screenshot({
      path: path.join(shots, "05-mood.png"),
      fullPage: true,
    });
    const before = await page.$$eval(".tr-t", (e) =>
      e.map((x) => x.textContent).join("|"),
    );
    await page.click('[data-act="again"]');
    await sleep(300);
    const after = await page.$$eval(".tr-t", (e) =>
      e.map((x) => x.textContent).join("|"),
    );
    check(before !== after, "mood: Yenile gives another list");

    // Discover + dislike
    await page.goto(base + "#/kesfet");
    await page.waitForSelector(".art");
    const n0 = await page.$$eval(".art", (e) => e.length);
    check(n0 === 10, "discover: 10 artists");
    const gone = await page.$eval(".art h3", (e) => e.textContent);
    await page.click(".art [data-ano]");
    check(
      !(
        await page.$$eval(".art h3", (e) => e.map((x) => x.textContent))
      ).includes(gone),
      "discover: dislike removes",
    );
    await page.click("#more");
    await sleep(500);
    check((await page.$$eval(".art", (e) => e.length)) >= 18, "discover: more");
    await page.screenshot({ path: path.join(shots, "06-discover.png") });
    await page.goto(base + "#/");
    await page.waitForSelector(".rail");
    check(
      !(
        await page.$$eval(".acard b", (e) => e.map((x) => x.textContent))
      ).includes(gone),
      "discover: disliked gone from home",
    );

    // Profile
    await page.goto(base + "#/profil");
    await page.waitForSelector(".stats");
    check((await page.$$(".hours i")).length === 24, "profile: hours chart");
    check(
      (await page.$eval(".bars li span", (e) => e.textContent)) === "Duman",
      "profile: top artist",
    );
    await page.screenshot({
      path: path.join(shots, "07-profile.png"),
      fullPage: true,
    });

    // Year in review
    await page.goto(base + "#/");
    await page.waitForSelector(".yil");
    check(
      (await page.$eval(".yil b", (e) => e.textContent)).startsWith("2024"),
      "year: home banner for the latest year",
    );
    await page.click(".yil");
    await page.waitForSelector(".cmp");
    check((await page.$$(".cmp-col")).length === 2, "year: Wrapped comparison");
    check(
      (await page.$$(".lhead .chips .chip")).length === 2,
      "year: two years to pick",
    );
    await page.screenshot({
      path: path.join(shots, "10-year.png"),
      fullPage: true,
    });
    await page.click("#story");
    await page.waitForSelector(".story:not([hidden]) .st-body");
    const nSlides = await page.$$eval(".st-prog i", (e) => e.length);
    check(nSlides >= 8, "year: story slides " + nSlides);
    await page.screenshot({ path: path.join(shots, "11-story-1.png") });
    for (let k = 0; k < 2; k++) await page.mouse.click(350, 400);
    await page.screenshot({ path: path.join(shots, "12-story-3.png") });
    for (let k = 0; k < nSlides; k++) {
      if (await page.$(".story [data-share]")) break;
      await page.mouse.click(350, 400);
    }
    await page.waitForSelector(".story canvas");
    await sleep(600);
    const inked = await page.$eval(".story canvas", (cv) => {
      const d = cv
        .getContext("2d")
        .getImageData(0, 0, cv.width, cv.height).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4000) if (d[i] > 200) lit++;
      return { w: cv.width, h: cv.height, lit };
    });
    check(
      inked.w === 1080 && inked.h === 1920 && inked.lit > 20,
      "year: share card drawn (" + inked.lit + ")",
    );
    await page.screenshot({ path: path.join(shots, "13-story-card.png") });
    await page.click(".st-x");
    check(await page.$eval("#st", (e) => e.hidden), "year: story closes");

    // Stories to share: pick, render, download all as a ZIP.
    await page.goto(base + "#/ozet/2024");
    await page.waitForSelector('a[href="#/ozet/2024/paylas"]');
    await page.click('a[href="#/ozet/2024/paylas"]');
    await page.waitForSelector(".story-pick");
    const nCards = await page.$$eval(".story-pick", (e) => e.length);
    check(nCards >= 10, "stories: cards to pick " + nCards);
    check(
      (await page.$$eval(".story-pick .nw-tag", (e) => e.length)) >= 5,
      "stories: several marked as not in Wrapped",
    );
    await page.waitForFunction(
      () => document.querySelector("#paylas").textContent === "Paylaş",
      { timeout: 60000 },
    );
    const blank = await page.$$eval(
      ".story-pick canvas",
      (cs) =>
        cs.filter((cv) => {
          const d = cv
            .getContext("2d")
            .getImageData(0, 0, cv.width, cv.height).data;
          let lit = 0;
          for (let i = 0; i < d.length; i += 400) if (d[i] > 180) lit++;
          return lit < 5;
        }).length,
    );
    check(blank === 0, "stories: every thumbnail drawn (blank " + blank + ")");
    await page.screenshot({
      path: path.join(shots, "16-stories.png"),
      fullPage: true,
    });
    await page.click("#hepsi");
    await page.waitForFunction(
      (n) =>
        document.querySelector("#pn").textContent === String(n) &&
        document.querySelector("#paylas").textContent === "Paylaş",
      { timeout: 90000 },
      nCards,
    );
    check(true, "stories: all picked and rendered");
    const dlDir = path.join(shots, "dl");
    fs.rmSync(dlDir, { recursive: true, force: true });
    fs.mkdirSync(dlDir, { recursive: true });
    const cdp = await page.createCDPSession();
    await cdp.send("Browser.setDownloadBehavior", {
      behavior: "allow",
      downloadPath: dlDir,
    });
    await page.click("#indir");
    let zipName = "";
    for (let i = 0; i < 40 && !zipName; i++) {
      await sleep(250);
      zipName = fs.readdirSync(dlDir).find((f) => f.endsWith(".zip")) || "";
    }
    check(!!zipName, "stories: ZIP downloaded (" + zipName + ")");
    if (zipName) {
      const { unzip } = await import("../public/js/zip.js");
      const buf = fs.readFileSync(path.join(dlDir, zipName));
      const got = await unzip(
        buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        /\.png$/i,
      );
      const pngs = Object.keys(got);
      check(
        pngs.length === nCards,
        "stories: ZIP holds every card (" + pngs.length + ")",
      );
    }
    await page.click(".story-pick");
    check(
      (await page.$eval("#pn", (e) => e.textContent)) === String(nCards - 1),
      "stories: a tap unpicks",
    );

    // Reload: opens from the device cache quickly.
    const t1 = Date.now();
    await page.goto(base + "#/", { waitUntil: "domcontentloaded" });
    await page.reload();
    await page.waitForSelector(".week");
    const again = Date.now() - t1;
    check(again < 3000, `reload: home again in ${again} ms (< 3 s)`);

    // Phone sizes: no sideways scroll, no tiny text, big enough buttons.
    const sizes = [
      [360, 740],
      [390, 844],
      [430, 932],
      [768, 1024],
      [1366, 860],
    ];
    for (const [w, h] of sizes) {
      await page.setViewport({
        width: w,
        height: h,
        isMobile: w < 800,
        hasTouch: w < 800,
      });
      for (const r of [
        "#/",
        "#/kesfet",
        "#/mod/parti",
        "#/profil",
        "#/ozet",
        "#/ozet/2024/paylas",
      ]) {
        await page.goto(base + r);
        await page.waitForSelector(
          r === "#/profil"
            ? ".stats"
            : r === "#/"
              ? ".week"
              : r === "#/ozet"
                ? ".cmp"
                : r.endsWith("paylas")
                  ? ".story-pick"
                  : ".tr",
          { timeout: 20000 },
        );
        await sleep(200);
        const res = await page.evaluate(() => {
          const over = document.documentElement.scrollWidth - window.innerWidth;
          const tiny = [...document.querySelectorAll("body *")].filter((el) => {
            if (
              !el.childNodes.length ||
              ![...el.childNodes].some(
                (n) => n.nodeType === 3 && n.textContent.trim(),
              )
            )
              return false;
            const r = el.getBoundingClientRect();
            if (!r.width) return false;
            return parseFloat(getComputedStyle(el).fontSize) < 11;
          }).length;
          const small = [
            ...document.querySelectorAll(
              "button, .btn, .chip, .ib, .dock a, .tabs a",
            ),
          ]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return (
                r.width &&
                r.height &&
                getComputedStyle(el).display !== "none" &&
                (r.height < 44 || r.width < 44)
              );
            })
            .map((el) => el.className || el.tagName);
          return { over, tiny, small };
        });
        check(
          res.over <= 0 && res.tiny === 0 && res.small.length === 0,
          `${w}x${h} ${r}: over ${res.over}, tiny ${res.tiny}, small ${res.small.slice(0, 3).join(",")}`,
        );
      }
      await page.goto(base + "#/");
      await page.waitForSelector(".week");
      await page.screenshot({ path: path.join(shots, `08-home-${w}.png`) });
    }

    // Like this one, without any export: search, pick, a list.
    await page.goto(base + "#/");
    await page.waitForSelector(".like-cta");
    check(true, "like: offered on the home page");
    await page.goto(base + "#/benzer");
    await page.type(".search input", "Sanatçı 050");
    await page.waitForSelector(".seeds .seed");
    check(
      (
        await page.$$eval(".seed-k", (e) => e.map((x) => x.textContent))
      ).includes("Albüm"),
      "like: songs and albums to pick",
    );
    await page.screenshot({ path: path.join(shots, "17-like-search.png") });
    await page.click(".seeds .seed");
    await page.waitForSelector(".tracks .tr", { timeout: 60000 });
    const nLike = await page.$$eval(".tracks .tr", (e) => e.length);
    check(nLike >= 20, "like: a list of " + nLike);
    check(
      /gibi$/.test(await page.$eval(".lhead h1", (e) => e.textContent)),
      "like: titled after the seed",
    );
    check(!!(await page.$(".seed-cover")), "like: the seed's cover on top");
    const firstRow = await page
      .$eval(".tracks.pl .tr:first-child", (e) => ({
        t: e.querySelector(".tr-t").textContent,
        w: e.querySelector(".tr-w").textContent,
      }))
      .catch(() => null);
    const seedTitle = (
      await page.$eval(".lhead h1", (e) => e.textContent)
    ).replace(/ gibi$/, "");
    check(
      !!firstRow && firstRow.t === seedTitle && /Seçtiğin/.test(firstRow.w),
      "like: the picked song opens the playlist",
    );
    check(
      /şarkı · yaklaşık \d+ dk/.test(
        await page.$eval(".lhead .sub", (e) => e.textContent),
      ),
      "like: the playlist's length",
    );
    await page.screenshot({ path: path.join(shots, "18-like-list.png") });
    await page.goto(base + "#/benzer");
    await page.waitForSelector(".seeds .seed");
    check(
      (await page.$$(".seeds .seed")).length >= 1,
      "like: the last pick is remembered",
    );

    // Quick start without data.
    await page.setViewport({
      width: 390,
      height: 844,
      isMobile: true,
      hasTouch: true,
    });
    await page.goto(base + "#/profil");
    await page.waitForSelector("#wipe");
    page.once("dialog", (d) => d.accept());
    await page.click("#wipe");
    await page.waitForSelector(".drop");
    check(
      await page.evaluate(() => !localStorage.getItem("tini-profil-v1")),
      "wipe: data removed",
    );
    check(
      !!(await page.$('.intro a[href="#/benzer"]')),
      "like: offered on the intro (no data needed)",
    );

    // YouTube Music: the steps tab, then a Takeout ZIP.
    await page.$eval('[data-svc="yt"]', (b) => b.click());
    check(
      (await page.$eval('[data-steps="yt"]', (e) => e.offsetHeight > 0)) &&
        (await page.$eval('[data-steps="sp"]', (e) => e.offsetHeight === 0)),
      "yt: Takeout steps shown on its tab",
    );
    await page.screenshot({
      path: path.join(shots, "14-yt-steps.png"),
      fullPage: true,
    });
    const ytPath = path.join(shots, "takeout-20261202T000000Z-001.zip");
    fs.writeFileSync(ytPath, ytZip);
    await (await page.$(".drop input")).uploadFile(ytPath);
    await page.waitForSelector(".week", { timeout: 60000 });
    check(
      (await page.$$(".rail .acard")).length >= 10,
      "yt: recommendations from a Takeout",
    );
    await page.goto(base + "#/mod/enerjik");
    await page.waitForSelector(".tr");
    const fgHref = await page.$$eval(".tr", (rows) => {
      const own = rows.find((r) => !r.querySelector(".new"));
      return own ? own.querySelector("a.ib").href : "";
    });
    check(
      /music\.youtube\.com\/watch\?v=/.test(fgHref),
      "yt: own songs open in YouTube Music (" + fgHref.slice(0, 40) + ")",
    );
    await page.goto(base + "#/hafta");
    await page.waitForSelector(".tr");
    const newHref = await page.$eval(".tr a.ib", (a) => a.href);
    check(
      newHref.startsWith("https://music.youtube.com/search?q="),
      "yt: new songs searched in YouTube Music",
    );
    check(
      /YouTube Music/.test(
        await page.$eval("details.how summary", (e) => e.textContent),
      ),
      "yt: list export names YouTube Music",
    );
    await page.goto(base + "#/profil");
    await page.waitForSelector(".stats");
    check(
      /YouTube kaydetmez/.test(
        await page.$eval(".stats", (e) => e.textContent),
      ),
      "yt: no skip rate claimed",
    );
    await page.goto(base + "#/ozet");
    await page.waitForSelector(".cmp");
    check(
      /Recap ile/.test(await page.$eval(".sec h2", (e) => e.textContent)),
      "yt: compared with Recap",
    );
    await page.screenshot({
      path: path.join(shots, "15-yt-year.png"),
      fullPage: true,
    });
    await page.goto(base + "#/profil");
    await page.waitForSelector("#wipe");
    page.once("dialog", (d) => d.accept());
    await page.click("#wipe");
    await page.waitForSelector(".drop");
    await page.goto(base + "#/basla");
    await page.type(".search input", "Sanatçı 05");
    await page.waitForSelector(".pick");
    const picks = await page.$$(".pick");
    for (const p of picks.slice(0, 3)) await p.click();
    check(
      !(await page.$eval("#pgo", (e) => e.disabled)),
      "quick start: three picks enable the button",
    );
    await page.screenshot({ path: path.join(shots, "09-quick.png") });
    await page.click("#pgo");
    await page.waitForSelector(".week", { timeout: 60000 });
    check(
      (await page.$$(".rail .acard")).length >= 10,
      "quick start: recommendations without an export",
    );

    check(
      errors.length === 0,
      "no page errors" +
        (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""),
    );
  } finally {
    await b.close();
    srv.kill();
  }
  return fails;
}
