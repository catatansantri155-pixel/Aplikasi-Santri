import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup as render } from "react-dom/server";
import AksesPwa from "../src/components/AksesPwa";
import { LayarMuatAkses, RangkaHalaman } from "../src/components/Muat";
import Panduan from "../src/components/PanduanAplikasi";
import Beranda from "../src/components/BerandaMonitoring";
import { jendelaAplikasi, petunjukPemasangan } from "../src/lib/pwa";
import { langkahPanduan } from "../src/lib/panduan";
import { kotakSorot, letakPanduan } from "../src/lib/panduan-posisi";
import { menuTampilBeranda } from "../src/lib/beranda";
import { SEMUA_PERAN } from "../src/lib/peran";
import manifest from "../src/app/manifest";
async function main() {
  const layar = { top: 0, left: 0, width: 390, height: 844 };
  const menu = kotakSorot({ top: 140, left: 16, width: 85, height: 100 }, layar)!;
  assert.deepEqual(menu, { top: 135, left: 11, width: 95, height: 110 });
  const bawah = letakPanduan(menu, layar, 316, 154);
  assert.equal(bawah.top, menu.top + menu.height + 10, "Kartu tepat di bawah ikon");
  assert.equal(bawah.left, 10, "Tidak melewati sisi kiri layar");
  const nav = kotakSorot({ top: 774, left: 0, width: 390, height: 70 }, layar)!;
  const atas = letakPanduan(nav, layar, 316, 170);
  assert.equal(atas.top + 170 + 10, nav.top, "Navigasi bawah tidak tertutup");
  assert.equal(kotakSorot({ top: -200, left: 0, width: 50, height: 20 }, layar), null);
  const kanan = letakPanduan({ top: 20, left: 0, height: 800, width: 200 }, { ...layar, width: 1280 }, 316, 170);
  assert.equal(kanan.left, 210, "Navigasi desktop tidak tertutup");
  const kecil = letakPanduan({ top: 130, left: 10, width: 100, height: 150 }, { ...layar, width: 320, height: 360 }, 300, 200);
  assert.equal(kecil.top, 10);
  assert.equal(kecil.maxHeight, 110, "Isi kartu menyesuaikan ruang sempit");
  const tengah = letakPanduan(null, layar, 316, 154);
  assert.equal(tengah.top, (844 - 154) / 2);
  const loading = render(<LayarMuatAkses />);
  assert.ok(loading.includes('role="status"') && loading.includes("Menyiapkan aplikasi"));
  assert.ok(!loading.includes("<img"), "Loading tanpa logo header");
  assert.ok(loading.includes('class="layar-muat-indikator"') && !loading.includes('class="putaran"'),
    "Loader awal hanya menggunakan bilah kecil, bukan lingkaran");
  const cssMuat = readFileSync("src/app/akses-awal-ui.css", "utf8");
  const blokMuat = cssMuat.match(/\.layar-muat-akses\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(blokMuat, /background:\s*var\(--latar\)/, "Loader mengikuti latar tema");
  assert.doesNotMatch(blokMuat, /gradient|box-shadow/, "Loader tanpa bayangan atau gradasi besar");

  assert.ok(render(<RangkaHalaman />).includes("rangka-halaman"));
  // Pastikan Beranda tidak lagi membaca sumber riwayat modul.
  const homeRoute = readFileSync("src/app/page.tsx", "utf8");
  for (const name of ["ambilSetoranTerakhir", "ambilCatatanTerbaru", "ambilRiwayatKehadiranSantri", "ambilDaftarSesi", "ambilStatistikBeranda", "Setoran Terakhir", "beranda-catatan-anak", "judul-anak-beranda", "beranda-daftar-anak", "Anak Saya", "Belum ada anak tertaut"])
    assert.ok(!homeRoute.includes(name), "Riwayat tidak dimuat di Beranda: " + name);
  assert.ok(homeRoute.includes("ambilDaftarSantri"), "Pencarian eksplisit tetap tersedia");
  const daftarSantri = readFileSync("src/app/santri/page.tsx", "utf8");
  const navigasi = readFileSync("src/components/NavBawah.tsx", "utf8");
  assert.ok(daftarSantri.includes("Anak Saya") && navigasi.includes('label: "Anak Saya"'), "Modul dan navigasi Anak Saya tetap tersedia");
  assert.equal(jendelaAplikasi(false, false, false), false);
  assert.equal(jendelaAplikasi(true, false), true);
  assert.equal(jendelaAplikasi(false, false, true), true);
  assert.equal(petunjukPemasangan("Macintosh", 5).platform, "iPhone / iPad");
  assert.equal(petunjukPemasangan("Android", 1).platform, "Android");
  for (const r of SEMUA_PERAN) {
    const l = langkahPanduan(r);
    const menu = menuTampilBeranda(r);
    const targetMenu = l.filter((x) => x.target?.startsWith("menu:")).map((x) => x.target);
    assert.deepEqual(targetMenu, menu.map((m) => `menu:${m.href}`));
    for (const target of ["lainnya", "informasi", "notifikasi", "navigasi"])
      assert.equal(l.filter((x) => x.target === target).length, 1);
    assert.ok(!l.some((x) => x.target === "aktivitas"));
    assert.ok(l.every((x) => x.ikon && x.isi.trim()));
    const html = render(<Beranda profil={{ id: r, nama: "Akun Uji", peran: r }} memuatProfil={false} memuatData={false} modeContoh={false} santri={[]} galat={false} onMuatUlang={() => {}} />);
    assert.ok(!html.includes("beranda-pelengkap") && !html.includes("judul-anak-beranda") && !html.includes("beranda-daftar-anak"), `${r}: Beranda tanpa daftar anak`);
    for (const target of [...targetMenu, "lainnya", "informasi"])
      assert.ok(html.includes(`data-panduan="${target}"`), `${r}: target ${target} benar-benar ada`);
  }
  const m = manifest();
  assert.equal(m.display, "standalone");
  assert.equal(m.scope, "/");
  assert.equal(m.id, "/");
  for (const i of m.icons!)
    assert.ok(readFileSync("public" + i.src).length > 0);
  const home = render(
    <Beranda
      profil={{ id: "admin", nama: "Admin", peran: "admin" }}
      memuatProfil={false}
      memuatData={false}
      modeContoh={false}
      santri={[]}
      galat={false}
      onMuatUlang={() => {}}
    />,
  );
  assert.ok(!home.includes("info-hapus"));
  assert.ok(!home.includes("banner-kelola"));
  assert.ok(!home.includes("Ubah informasi"));
  assert.ok(home.includes("aksi-ringkas"));
  assert.ok(home.includes('data-panduan="lainnya"'));
  const { JSDOM } = await import(process.env.JSDOM_MODULE || "jsdom");
  const dom = new JSDOM(
    '<!doctype html><div id="root"></div><button data-panduan="menu:/santri">Santri</button>',
    { url: "https://pondok.test/", pretendToBeVisual: true },
  );
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
    innerWidth: 1024,
    innerHeight: 768,
  });
  Object.defineProperty(globalThis, "navigator", {
    value: dom.window.navigator,
    configurable: true,
  });
  globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(
    dom.window,
  );
  globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(
    dom.window,
  );
  dom.window.HTMLElement.prototype.scrollIntoView = function () {};
  dom.window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  dom.window.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  const media = new Map<string, any>();
  dom.window.matchMedia = (q: string) => {
    if (!media.has(q))
      media.set(q, {
        matches: false,
        addEventListener(_s: string, f: () => void) {
          this.f = f;
        },
        removeEventListener() {},
      });
    return media.get(q);
  };
  let enregistre = 0;
  Object.defineProperty(dom.window, "isSecureContext", { value: true });
  const sw = Object.assign(new dom.window.EventTarget(), {
    controller: { scriptURL: "https://pondok.test/sw.js" },
    register: async () => { enregistre++; },
  });
  Object.defineProperty(navigator, "serviceWorker", { value: sw });
  const mount = () => createRoot(document.getElementById("root")!);
  let root = mount();
  await act(async () => {
    root.render(
      <AksesPwa>
        <p id="contenu">Données privées</p>
      </AksesPwa>,
    );
  });
  assert.ok(document.querySelector(".pwa-gerbang.akses-kaca[data-varian='pasang']"));
  assert.equal(document.querySelectorAll(".akses-slide-foto img").length, 6, "Enam ilustrasi sama seperti login");
  assert.equal(document.querySelectorAll(".akses-slide button").length, 0, "Slide tanpa kontrol tambahan");
  assert.ok(document.querySelector("main.akses-form-panel[aria-labelledby='pwa-judul']"));
  assert.equal(document.querySelector(".pwa-identitas"), null);
  assert.equal(document.querySelector("#pwa-judul")?.textContent, "Pasang aplikasi");
  assert.equal(document.querySelector("#contenu"), null);
  assert.equal(enregistre, 1);
  assert.equal(
    document.querySelector('.pwa-gerbang button[aria-label="Tutup"]'),
    null,
  );
  assert.equal(
    document.querySelector(".pwa-pasang")?.textContent?.trim(),
    "Pasang sekarang",
  );
  await act(async () =>
    (document.querySelector(".pwa-pasang") as HTMLButtonElement).click(),
  );
  assert.ok(document.querySelector("dialog[open]"));
  await act(async () =>
    (
      Array.from(document.querySelectorAll("dialog button")).find(
        (b) => b.textContent === "Kembali",
      ) as HTMLButtonElement
    ).click(),
  );
  assert.equal(document.querySelector("dialog[open]"), null);
  assert.ok(document.querySelector(".pwa-gerbang"));
  let prompts = 0;
  const event = new dom.window.Event("beforeinstallprompt", {
    cancelable: true,
  });
  Object.assign(event, {
    prompt: async () => {
      prompts++;
    },
    userChoice: Promise.resolve({ outcome: "accepted" }),
  });
  await act(async () => {
    dom.window.dispatchEvent(event);
  });
  assert.equal(event.defaultPrevented, true);
  await act(async () => {
    (document.querySelector(".pwa-pasang") as HTMLButtonElement).click();
  });
  assert.equal(prompts, 1);
  await act(async () => {
    dom.window.dispatchEvent(new dom.window.Event("appinstalled"));
  });
  assert.equal(document.querySelector("#contenu"), null);
  assert.ok(document.body.textContent!.includes("ikon aplikasi"));
  const mode = media.get("(display-mode: standalone)");
  await act(async () => {
    mode.matches = true;
    mode.f();
  });
  assert.ok(document.querySelector("#contenu"));
  await act(async () => { sw.dispatchEvent(new dom.window.Event("controllerchange")); });
  assert.ok(document.body.textContent!.includes("Versi aplikasi baru tersedia"));
  assert.ok(document.querySelector("#contenu"), "Pembaruan tidak otomatis memuat ulang / membuang isian");
  await act(async () => { (Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="Nanti") as HTMLButtonElement).click(); });
  assert.ok(!document.body.textContent!.includes("Versi aplikasi baru tersedia"));
  await act(async () => root.unmount());
  mode.matches = false;
  (globalThis as any).__pathname = "/atur-sandi";
  root = mount();
  await act(async () =>
    root.render(
      <AksesPwa>
        <p id="reset">Reset</p>
      </AksesPwa>,
    ),
  );
  assert.ok(document.querySelector("#reset"));
  await act(async () => root.unmount());
  (globalThis as any).__pathname = "/lupa-sandi";
  root = mount();
  await act(async () => root.render(<AksesPwa><p id="minta-ulang">Minta ulang</p></AksesPwa>));
  assert.ok(document.querySelector("#minta-ulang"), "Browser pembuka email bisa meminta tautan baru");
  await act(async () => root.unmount());
  (globalThis as any).__pathname = "/";
  const claims = new Set<string>();
  let attempts = 0;
  (globalThis as any).__panduanClient = {
    from: (t: string) => {
      assert.equal(t, "panduan_pengguna");
      return {
        insert: async ({ profile_id }: any) => {
          attempts++;
          if (claims.has(profile_id)) return { error: { code: "23505" } };
          claims.add(profile_id);
          return { error: null };
        },
      };
    },
  };
  const show = async (id: string) => {
    root = mount();
    await act(async () => {
      root.render(<Panduan profil={{ id, peran: "wali" }} siap />);
    });
  };
  await show("wali-a");
  assert.ok(document.querySelector("dialog[open]"));
  assert.ok(document.body.textContent!.includes("Selamat datang"));
  await act(async () => {
    (document.querySelector(".panduan-lewati") as HTMLButtonElement).click();
  });
  assert.equal(document.querySelector("dialog"), null);
  await act(async () =>
    root.render(
      <Panduan profil={{ id: "wali-a", peran: "wali" }} siap={false} />,
    ),
  );
  await act(async () =>
    root.render(<Panduan profil={{ id: "wali-a", peran: "wali" }} siap />),
  );
  assert.equal(
    document.querySelector("dialog"),
    null,
    "Refresh data tidak mengulang panduan",
  );
  await act(async () => root.unmount());
  await show("wali-a");
  assert.equal(document.querySelector("dialog"), null);
  await act(async () => root.unmount());
  await show("wali-b");
  assert.ok(document.querySelector("dialog[open]"));
  await act(async () => root.unmount());
  assert.equal(attempts, 3);
  dom.window.history.replaceState({}, "", "/?panduan=ulang");
  await show("wali-a");
  assert.ok(document.querySelector("dialog[open]"));
  assert.equal(attempts, 4);
  await act(async () => root.unmount());
  dom.window.close();
  const handlers: any = {},
    writes: string[] = [],
    keys = ["santri-public-v0", "unrelated-cache"];
  let online = true, cacheOpens = 0;
  const offline = new Response("offline"),
    ctx: any = {
      self: {
        location: { origin: "https://pondok.test" },
        addEventListener: (n: string, f: any) => (handlers[n] = f),
        skipWaiting: async () => {},
        clients: { claim: async () => {} },
      },
      URL,
      AbortController,
      setTimeout,
      clearTimeout,
      Request: class {
        constructor(
          public url: string,
          public options: any,
        ) {}
      },
      Response,
      caches: {
        open: async () => {
          cacheOpens++;
          return {
          add: async (r: any) => {
            assert.equal(r.options.credentials, "omit");
            writes.push(r.url);
          },
          };
        },
        match: async (_path: string, opts: {cacheName: string}) => {
          assert.match(opts.cacheName, /^santri-public-v\d+$/);
          return offline.clone();
        },
        keys: async () => keys,
        delete: async (k: string) => {
          assert.ok(k.startsWith("santri-public-"));
        },
      },
      fetch: async () => {
        if (!online) throw Error("offline");
        return new Response("private");
      },
    };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), ctx);
  await new Promise<void>((resolve) =>
    handlers.install({ waitUntil: (p: any) => p.then(resolve) }),
  );
  assert.deepEqual(writes, [
    "/offline.html",
    "/brand/logo-192.png",
    "/brand/logo-512.png",
  ]);
  let called = false;
  handlers.fetch({
    request: {
      method: "GET",
      mode: "cors",
      url: "https://pondok.test/api/private",
    },
    respondWith: () => (called = true),
  });
  assert.equal(called, false);
  let response: any;
  handlers.fetch({
    request: {
      method: "GET",
      mode: "navigate",
      url: "https://pondok.test/kesehatan",
    },
    respondWith: (p: any) => (response = p),
  });
  assert.equal(await (await response).text(), "private");
  assert.equal(writes.length, 3);
  online = false;
  handlers.fetch({
    request: {
      method: "GET",
      mode: "navigate",
      url: "https://pondok.test/akun",
    },
    respondWith: (p: any) => (response = p),
  });
  assert.equal(await (await response).text(), "offline");
  assert.equal(writes.length, 3);
  assert.equal(cacheOpens, 1, "Fetch tidak membuat ulang cache worker lama");
  handlers.fetch({
    request: { method: "GET", mode: "no-cors", url: "https://pondok.test/brand/logo-192.png" },
    respondWith: (p: any) => (response = p),
  });
  assert.equal(await (await response).text(), "offline");
  called = false;
  handlers.fetch({
    request: { method: "GET", mode: "cors", url: "https://pondok.test/brand/logo-192.png?private=1" },
    respondWith: () => (called = true),
  });
  assert.equal(called, false);
  assert.equal(writes.length, 3);
  console.log(
    "Lulus: panduan per akun/ulang manual, gerbang PWA tanpa lewati, pemasangan sekali per event, reset sandi, cache publik saja, dan aksi beranda bersih.",
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
