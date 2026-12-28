// Verifikasi gerbang jenis sesi per peran (perintah user 21 Nov 2026):
// pengajar hifzh hanya data hifzh, pengajar diniyyah hanya data
// diniyyah — di peta akses (lib/akses.ts) dan di level render
// (PanelAnalitik & RincianAktivitas). Jalankan lewat runner .cjs-nya.
import assert from "node:assert/strict";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  bolehAksesModul,
  bolehInput,
  daftarSesiUntukPeran,
  sesiBolehDilihat,
} from "../src/lib/akses";
import PanelAnalitik from "../src/components/PanelAnalitik";
import RincianAktivitas from "../src/components/RincianAktivitas";

/* ---- 1. Matriks daftar sesi per peran ---- */
assert.deepEqual(daftarSesiUntukPeran("admin"), ["hifzh", "diniyyah", "ekstrakurikuler"]);
assert.deepEqual(daftarSesiUntukPeran("pengajar_hifzh"), ["hifzh"]);
assert.deepEqual(daftarSesiUntukPeran("pengajar_diniyyah"), ["diniyyah"]);
assert.deepEqual(daftarSesiUntukPeran("musyrif"), ["hifzh", "diniyyah", "ekstrakurikuler"]);
assert.deepEqual(daftarSesiUntukPeran("wali"), ["hifzh", "diniyyah", "ekstrakurikuler"]);
assert.deepEqual(daftarSesiUntukPeran("pengajar_ekstrakurikuler"), ["ekstrakurikuler"]);
assert.deepEqual(daftarSesiUntukPeran(null), []);
assert.deepEqual(daftarSesiUntukPeran(undefined), []);

/* ---- 2. sesiBolehDilihat: inti keluhan user ---- */
assert.equal(sesiBolehDilihat("pengajar_diniyyah", "hifzh"), false);
assert.equal(sesiBolehDilihat("pengajar_diniyyah", "diniyyah"), true);
assert.equal(sesiBolehDilihat("pengajar_hifzh", "diniyyah"), false);
assert.equal(sesiBolehDilihat("pengajar_hifzh", "hifzh"), true);
assert.equal(sesiBolehDilihat("admin", "hifzh"), true);
assert.equal(sesiBolehDilihat("admin", "diniyyah"), true);
assert.equal(sesiBolehDilihat(null, "hifzh"), false);
assert.equal(sesiBolehDilihat("pengajar_ekstrakurikuler", "ekstrakurikuler"), true);
assert.equal(sesiBolehDilihat("pengajar_ekstrakurikuler", "hifzh"), false);
assert.equal(sesiBolehDilihat("pengajar_ekstrakurikuler", "diniyyah"), false);
assert.equal(sesiBolehDilihat("pengajar_hifzh", "ekstrakurikuler"), false);
assert.equal(sesiBolehDilihat("pengajar_diniyyah", "ekstrakurikuler"), false);

/* ---- 3. Regresi peta modul & input: tidak berubah oleh gerbang sesi ---- */
assert.equal(bolehAksesModul("pengajar_diniyyah", "hifzh"), false);
assert.equal(bolehAksesModul("pengajar_diniyyah", "diniyyah"), true);
assert.equal(bolehAksesModul("pengajar_hifzh", "hifzh"), true);
assert.equal(bolehAksesModul("pengajar_hifzh", "diniyyah"), false);
assert.equal(bolehAksesModul("pengajar_diniyyah", "kehadiran"), true);
assert.equal(bolehAksesModul("pengajar_hifzh", "kehadiran"), true);
assert.equal(bolehInput("pengajar_diniyyah", "diniyyah"), true);
assert.equal(bolehInput("pengajar_diniyyah", "hifzh"), false);
assert.equal(bolehInput("admin", "kehadiran"), false);

/* ---- 3b. Gerbang Arsip Kredensial: modul admin HANYA admin ----
   Bagian "Arsip Kredensial" (email + sandi awal akun staf, perintah
   user 21 Nov 2026) tinggal di dalam halaman /admin yang digerbang
   modul "admin"; matriks ini memastikan tidak ada peran lain yang
   dapat membuka halamannya. Penegakan data: RLS arsip_kredensial
   hanya admin (migrasi 20261121150200). */
assert.equal(bolehAksesModul("admin", "admin"), true);
assert.equal(bolehAksesModul("pengajar_hifzh", "admin"), false);
assert.equal(bolehAksesModul("pengajar_diniyyah", "admin"), false);
assert.equal(bolehAksesModul("musyrif", "admin"), false);
assert.equal(bolehAksesModul("wali", "admin"), false);
assert.equal(bolehAksesModul("pengajar_ekstrakurikuler", "admin"), false);
assert.equal(bolehAksesModul(null, "admin"), false);
assert.equal(bolehAksesModul(undefined, "admin"), false);

/* ---- 4. PanelAnalitik: panel lintas peran tidak dirender ---- */
const propsPanel = {
  data: {
    hadir: null,
    setoran: null,
    olahraga: null,
    nilai: null,
    komposisi: null,
    hasil: null,
  },
  galat: {
    hadir: null,
    setoran: null,
    olahraga: null,
    nilai: null,
    komposisi: null,
  },
  muatUlang: {
    hadir() {},
    setoran() {},
    olahraga() {},
    nilai() {},
    komposisi() {},
  },
  semester: [],
  semesterId: "",
  onSemester() {},
};
const panelPenuh = render(<PanelAnalitik {...propsPanel} />);
assert.ok(panelPenuh.includes("Progres setoran hifzh"));
assert.ok(panelPenuh.includes("Nilai diniyyah"));
assert.equal((panelPenuh.match(/<section class="analitik-kartu /g) ?? []).length, 6);

const panelDiniyyah = render(
  <PanelAnalitik {...propsPanel} tampil={{ setoran: false }} />,
);
assert.ok(!panelDiniyyah.includes("Progres setoran hifzh"));
assert.ok(!panelDiniyyah.includes("Hasil setoran"));
assert.ok(!panelDiniyyah.includes("Setoran hifzh"));
assert.ok(panelDiniyyah.includes("Nilai diniyyah"));
assert.equal((panelDiniyyah.match(/<section class="analitik-kartu /g) ?? []).length, 4);

const panelHifzh = render(
  <PanelAnalitik {...propsPanel} tampil={{ nilai: false }} />,
);
assert.ok(panelHifzh.includes("Progres setoran hifzh"));
assert.ok(!panelHifzh.includes("Nilai diniyyah"));
assert.ok(!panelHifzh.includes("Rata-rata mapel"));
assert.equal((panelHifzh.match(/<section class="analitik-kartu /g) ?? []).length, 5);

/* ---- 5. RincianAktivitas beranda: batang setoran tersembunyi ---- */
const propsRincian = {
  statistik: { santri: 17, setoran: 8, kehadiran: 4, catatan: 0, olahraga: 2 },
  wali: false,
  memuat: false,
  galat: false,
  onMuatUlang() {},
};
const rincianPenuh = render(<RincianAktivitas {...propsRincian} />);
assert.ok(rincianPenuh.includes("Setoran hari ini"));
const rincianDiniyyah = render(
  <RincianAktivitas {...propsRincian} sembunyikanSetoran />,
);
assert.ok(!rincianDiniyyah.includes("Setoran hari ini"));
assert.ok(rincianDiniyyah.includes("Kehadiran hari ini"));

console.log("verifikasi-sesi-peran: SEMUA LULUS");
