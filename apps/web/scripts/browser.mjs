import { chromium } from "playwright";
import fs from "node:fs";
const url = "http://127.0.0.1:3175";
const b = await chromium.launch({ executablePath: process.env.CHROME });
const out = process.env.QA_OUT || "test-results";
fs.mkdirSync(out, { recursive: true });
const pages = [
  "",
  "santri",
  "santri/d0000000-0000-4000-8000-000000000001",
  "kehadiran",
  "hifzh",
  "diniyyah",
  "catatan",
  "laporan",
  "rekap",
  "grafik",
  "informasi",
  "notifikasi",
  "kalender",
  "olahraga",
  "perizinan",
  "kesehatan",
  "keuangan",
  "lainnya",
  "akun",
  "admin",
  "banner",
  "login",
  "daftar",
  "lupa-sandi",
  "atur-sandi",
];
try {
  for (const tema of ["terang", "gelap"])
    for (const teks of ["standar", "kecil", "besar"]) {
      const p = await b.newPage();
      await p.route("**/*", (r) =>
        new URL(r.request().url()).origin === url ? r.continue() : r.abort(),
      );
      await p.addInitScript(
        ([a, t]) => {
          Object.defineProperty(navigator, "standalone", { value: true });
          localStorage.setItem("santri.tampilan.tema", a);
          localStorage.setItem("santri.tampilan.teks", t);
        },
        [tema, teks],
      );
      let errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.status() + r.url());
      });
      p.on("console", (m) => {
        if (m.type() === "error" && !m.text().includes("ERR_FAILED"))
          errors.push(m.text().slice(0, 140));
      });
      for (const path of pages) {
        errors = [];
        await p.setViewportSize({ width: 390, height: 844 });
        await p.goto(url + "/" + path);
        await p.evaluate(() => document.fonts.ready);
        await p.waitForFunction(
          () =>
            document.body.innerText.trim().length > 12 &&
            !document.body.innerText.includes("Pasang sekarang"),
        );
        for (const width of [
          320, 360, 375, 390, 414, 430, 768, 1024, 1366, 1440, 1920,
        ]) {
          await p.setViewportSize({ width, height: 844 });
          const state = await p.evaluate(async () => {
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            );
            const root = document.documentElement;
            return {
              actual: location.pathname,
              w: root.scrollWidth,
              theme: root.dataset.tema,
              size: root.dataset.teks,
              body: document.body.innerText.slice(0, 42),
              ms: Math.round(
                performance.getEntriesByType("navigation")[0].loadEventEnd,
              ),
              heap: performance.memory?.usedJSHeapSize,
              broken: [...document.images].filter(
                (i) => i.complete && !i.naturalWidth,
              ).length,
            };
          });
          const ok =
            state.w <= width &&
            state.theme === tema &&
            state.size === teks &&
            !state.broken &&
            !errors.length &&
            !!state.body;
          if (!ok) process.exitCode = 1;
          const id = [
            path.replaceAll("/", "-") || "home",
            tema,
            teks,
            width,
          ].join("-");
          if (width === 390 || (!ok && width === 320) || !path)
            await p.screenshot({
              path: out + "/" + id + ".jpg",
              quality: 82,
              animations: "disabled",
            });
          console.log(JSON.stringify({ id, ok, ...state, errors }));
        }
      }
      await p.close();
    }
} finally {
  await b.close();
}
