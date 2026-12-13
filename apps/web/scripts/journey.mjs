import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const b = await chromium.launch({ executablePath: process.env.CHROME });
const out = process.env.QA_OUT || "test-results";
fs.mkdirSync(out, { recursive: true });
const base = "http://127.0.0.1:3175";
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(6000);
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  await p.goto(base);
  await p.getByText("Pasang sekarang").waitFor();
  await p.getByText("Cara memasang").click();
  await p.getByRole("dialog").waitFor();
  await p.screenshot({ path: out + "/install.png" });
  console.log("PASS install guide");
  const manifest = await p.request.get(base + "/manifest.webmanifest");
  assert.equal((await manifest.json()).display, "standalone");
  console.log("PASS manifest");
  await p.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { value: true }),
  );
  await p.goto(base + "/santri");
  const search = p.getByPlaceholder("Cari santri atau wali");
  await p.getByText("Fulan Bima (Contoh)", { exact: true }).waitFor();
  await p.screenshot({ path: out + "/before.png" });
  await search.fill("Alif");
  await p
    .getByText("Fulan Bima (Contoh)", { exact: true })
    .waitFor({ state: "hidden" });
  await p.screenshot({ path: out + "/after.png" });
  await p.getByText("Fulan Alif (Contoh)", { exact: true }).click();
  await p.waitForURL("**/santri/*");
  await p.getByText("Fulan Alif (Contoh)", { exact: true }).first().waitFor();
  console.log("PASS search and detail");
  await p.goto(base + "/akun");
  for (const name of ["Gelap", "Besar"])
    await p.getByRole("button", { name, exact: true }).click();
  await p.reload();
  await p.locator('html[data-tema="gelap"][data-teks="besar"]').waitFor();
  console.log("PASS preferences reload");
  await p.goto(base + "/admin");
  await p.getByPlaceholder("Nama lengkap santri").fill("QA Santri Uji");
  await p.getByPlaceholder("Nama ayah atau wali santri").fill("QA Wali Uji");
  await p.getByRole("button", { name: "Tambah santri", exact: true }).click();
  await p.getByText("QA Santri Uji", { exact: true }).first().waitFor();
  console.log("PASS temporary student");
  await p.getByText("Akun", { exact: true }).first().click();
  await p.getByText(/kata sandi sementara yang kuat/).waitFor();
  assert.equal(
    await p.getByText("Arsip kredensial", { exact: true }).count(),
    0,
  );
  await p.getByText(/hanya ditampilkan saat akun dibuat/).waitFor();
  console.log("PASS admin archive retired");
  await p.goto(base + "/kehadiran");
  await p.getByRole("button", { name: "H", exact: true }).first().click();
  await p
    .getByRole("button", { name: /Simpan [0-9]+ kehadiran/ })
    .first()
    .click();
  await p.getByText(/Tersimpan: [1-9]/).waitFor();
  console.log("PASS temporary attendance");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  const paths = await p.evaluate(async () =>
    (await (await caches.open("santri-public-v1")).keys())
      .map((x) => new URL(x.url).pathname)
      .sort(),
  );
  assert.deepEqual(paths, [
    "/brand/logo-192.png",
    "/brand/logo-512.png",
    "/offline.html",
  ]);
  console.log("PASS SW public cache");
  await p.context().setOffline(true);
  await p.reload();
  await p.getByText("Yuk, sambungkan kembali.").waitFor();
  await p.screenshot({ path: out + "/offline.png" });
  console.log("PASS offline");
} finally {
  await b.close();
}
