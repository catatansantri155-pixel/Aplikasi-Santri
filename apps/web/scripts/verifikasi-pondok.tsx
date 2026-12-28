import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  batasPeriode,
  cocokPeriode,
  SEMUA_PERIODE,
} from "../src/lib/filter-periode";
import {
  validasiInformasi,
  type IsianInformasi,
} from "../src/lib/data/informasi";
import InformasiPondok from "../src/components/InformasiPondok";
import BannerUtamaBeranda from "../src/components/BannerUtamaBeranda";
import { SLIDE_BERANDA, MOTIVASI_HARIAN, indeksMotivasiHarian } from "../src/lib/beranda-visual";
import BannerMotivasi, {
  BANNER_MOTIVASI,
} from "../src/components/BannerMotivasi";
import Beranda from "../src/components/BerandaMonitoring";
assert.deepEqual(batasPeriode({ mode: "bulan", nilai: "2024-02" }), {
  mulai: "2024-02-01",
  selesai: "2024-02-29",
});
assert.deepEqual(batasPeriode({ mode: "bulan", nilai: "2025-02" }), {
  mulai: "2025-02-01",
  selesai: "2025-02-28",
});
assert.deepEqual(batasPeriode({ mode: "tahun", nilai: "2026" }), {
  mulai: "2026-01-01",
  selesai: "2026-12-31",
});
assert.equal(batasPeriode(SEMUA_PERIODE), null);
for (const nilai of [
  "2025-02-29",
  "2026-13-01",
  "2026-11-00",
  "2026-11-31",
  "",
])
  assert.throws(() => batasPeriode({ mode: "tanggal", nilai }));
assert.ok(cocokPeriode("2026-11-30", { mode: "bulan", nilai: "2026-11" }));
assert.ok(!cocokPeriode("2026-12-01", { mode: "bulan", nilai: "2026-11" }));
assert.ok(!cocokPeriode("2026-11-01", { mode: "tahun", nilai: "26" }));
const isi: IsianInformasi = {
  judul: " Judul informasi ",
  isi: " Isi informasi untuk seluruh akun pondok. ",
  status: "draf",
  kategori: "Pengumuman",
  tanggal: "2026-11-05",
};
assert.equal(validasiInformasi(isi).judul, "Judul informasi");
assert.throws(() => validasiInformasi({ ...isi, judul: "a" }));
assert.throws(() => validasiInformasi({ ...isi, isi: "singkat" }));
assert.throws(() => validasiInformasi({ ...isi, tanggal: "2026-02-30" }));
assert.equal(SLIDE_BERANDA.length, 8);
assert.equal(new Set(SLIDE_BERANDA.map((s) => s.gambar)).size, 8);
assert.equal(new Set(SLIDE_BERANDA.map((s) => s.judul)).size, 8);
for (const slide of SLIDE_BERANDA) assert.ok(existsSync("public" + slide.gambar));
const hero = render(<BannerUtamaBeranda />);
assert.equal((hero.match(/class="beranda-slide-teks"/g) ?? []).length, 8);
assert.ok(!hero.includes("<button") && !hero.includes("<a "));
assert.equal(MOTIVASI_HARIAN.length, 90);
assert.equal(new Set(MOTIVASI_HARIAN).size, 90);
const sebelum = indeksMotivasiHarian(new Date("2026-12-19T16:59:59Z"));
const sesudah = indeksMotivasiHarian(new Date("2026-12-19T17:00:00Z"));
assert.equal(sesudah, (sebelum + 1) % 90, "Pesan berganti pada tengah malam WIB");
assert.equal(indeksMotivasiHarian(new Date("2026-12-20T00:00:00Z")), sesudah);
assert.equal(BANNER_MOTIVASI.length, 7);
for (let i = 1; i <= 7; i++)
  assert.ok(existsSync(`public/images/banner/suasana-${i}.webp`));
const banner = render(<BannerMotivasi />);
// Desain terbaru hanya merender satu gambar aktif, 7 aset di atas
// tetap tersedia untuk rotasi otomatis (tidak ada kontrol tambahan).
assert.equal((banner.match(/<img /g) ?? []).length, 1);
assert.ok(banner.includes('src="/images/banner/suasana-1.webp"'));
assert.ok(banner.includes('aria-label="Motivasi santri"'));
assert.ok(banner.includes(MOTIVASI_HARIAN[0]));
assert.ok(!banner.includes("<button"));
assert.ok(
  !banner.includes("Jeda") &&
    !banner.includes("Lanjutkan") &&
    !banner.includes("banner-keterangan"),
);
assert.ok(render(<InformasiPondok peran="admin" />).includes("Buat informasi"));
for (const peran of [
  "wali",
  "musyrif",
  "pengajar_hifzh",
  "pengajar_diniyyah",
  "pengajar_ekstrakurikuler",
] as const)
  assert.ok(
    !render(<InformasiPondok peran={peran} />).includes("Buat informasi"),
  );
const home = render(
  <Beranda
    profil={{ nama: "Admin", peran: "admin" }}
    memuatProfil={false}
    memuatData={false}
    modeContoh={false}
    santri={[]}
    galat={false}
    onMuatUlang={() => {}}
  />,
);
assert.ok(
  home.includes('href="/lainnya"') &&
    home.includes("Informasi Terbaru dari Pondok"),
);
assert.ok(
  !home.includes("Ringkasan Hari Ini") && !home.includes("beranda-info-pondok"),
);
assert.ok(
  home.indexOf("banner-gambar") > home.indexOf('id="judul-menu-beranda"'),
);
assert.ok(
  !home.includes("beranda-pelengkap") && !home.includes("beranda-daftar-anak"),
  "Beranda tidak menampilkan pelengkap data pribadi",
);
assert.ok(home.includes("beranda-menu-lingkaran"));
assert.ok(!home.includes("beranda-aktivitas-terakhir"), "Ringkasan lama tidak dikembalikan");
console.log(
  "Lulus: periode/tahun kabisat, validasi informasi, 7 aset dan kontrol banner, form admin, urutan beranda dan konten peran.",
);

const gambar =
  "11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222.webp";
assert.equal(
  validasiInformasi({ ...isi, isi: "", gambar_path: gambar }).isi,
  "",
);
assert.throws(() =>
  validasiInformasi({
    ...isi,
    isi: "",
    gambar_path: "https://example.com/a.png",
  }),
);
assert.throws(() =>
  validasiInformasi({ ...isi, isi: "x".repeat(12001), gambar_path: gambar }),
);
assert.throws(() =>
  validasiInformasi({
    ...isi,
    isi: "Silakan isi [tanggal] kegiatan",
    status: "terbit",
  }),
);
assert.equal(validasiInformasi({ ...isi, tema: "emas" }).tema, "emas");
import { validasiBerkasGambar } from "../src/lib/data/gambar-informasi";
assert.throws(() => validasiBerkasGambar({ type: "image/svg+xml", size: 50 }));
assert.throws(() => validasiBerkasGambar({ type: "image/png", size: 5242881 }));
assert.throws(() => validasiBerkasGambar({ type: "image/png", size: 0 }));
validasiBerkasGambar({ type: "image/jpeg", size: 5242880 });
import KartuInformasi from "../src/components/KartuInformasi";
const kartu = render(
  <KartuInformasi
    data={{
      ...isi,
      id: "uji",
      tema: "biru",
      gambar_path: gambar,
      gambar_url: "https://example.com/poster.png",
      created_at: "",
      updated_at: "",
    }}
  />,
);
assert.ok(
  kartu.includes('class="informasi-sampul"') &&
    kartu.includes('src="https://example.com/poster.png"') &&
    kartu.includes('alt=" Judul informasi "') &&
    kartu.includes("informasi-tema-biru") &&
    kartu.includes("Lihat gambar utuh"),
);
const teks = render(
  <KartuInformasi
    data={{
      ...isi,
      id: "uji",
      tema: "emas",
      gambar_path: null,
      created_at: "",
      updated_at: "",
    }}
  />,
);
assert.ok(
  !teks.includes("informasi-sampul") && teks.includes("informasi-tema-emas"),
);
console.log(
  "Lulus: poster opsional, batas berkas, validasi template sebelum terbit, kartu gambar dan teks.",
);
