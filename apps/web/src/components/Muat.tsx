/**
 * Komponen PEMUATAN MODERN bersama (perintah user 7 Nov 2026):
 * pengganti teks polos "Memuat …" dan layar kosong saat menunggu.
 *
 * - Putaran: indikator putar modern untuk aksi tombol yang sedang
 *   berjalan (simpan, masuk, daftar, dsb.) — mengikuti warna teks
 *   induknya lewat currentColor.
 * - PenandaMuat: bilah kecil + teks terpusat untuk pemuatan seksi.
 * - Rangka*: indikator netral tanpa tiruan kartu atau data latihan.
 *
 * Murni presentasi: tanpa logika data, tanpa kait (hooks), aman
 * dirender di server maupun klien.
 */
import type { CSSProperties } from "react";

export function Putaran({ ukuran = 18 }: { ukuran?: number }) {
  const gaya: CSSProperties = { width: ukuran, height: ukuran };
  return <span className="putaran" style={gaya} aria-hidden="true" />;
}

export function PenandaMuat({ teks }: { teks: string }) {
  return (
    <div className="penanda-muat" role="status" aria-live="polite">
      <span className="layar-muat-indikator" aria-hidden="true"><span /></span>
      <span>{teks}</span>
    </div>
  );
}

/** Loading sebelum halaman sesi tampil — tanpa logo/branding berulang. */
export function LayarMuatAkses({ teks = "Menyiapkan aplikasi…" }: { teks?: string }) {
  return (
    <main className="layar-muat-akses" role="status" aria-live="polite" aria-busy="true">
      <div className="layar-muat-kartu">
        <span className="layar-muat-indikator" aria-hidden="true"><span /></span>
        <span>{teks}</span>
      </div>
    </main>
  );
}

/** Seluruh placeholder modul memakai indikator netral, bukan tiruan
 * daftar santri, card, grafik, avatar, atau halaman data uji.
 * Nama API lama dipertahankan agar pemanggil tidak perlu diubah. */
export function RangkaDaftar({ jumlah = 5 }: { jumlah?: number }) {
  return <PenandaMuat teks={jumlah === 1 ? "Memuat data…" : "Memuat daftar…"} />;
}

export function RangkaBidang({ tinggi = 160 }: { tinggi?: number }) {
  return (
    <div style={{ minHeight: tinggi, display: "grid", placeItems: "center" }}>
      <PenandaMuat teks="Memuat data…" />
    </div>
  );
}

export function RangkaKartu() {
  return <PenandaMuat teks="Memuat data…" />;
}

export function RangkaGrafik() {
  return <PenandaMuat teks="Memuat grafik…" />;
}

export function RangkaHalaman({ daftar = false }: { daftar?: boolean }) {
  return (
    <div className="rangka-halaman" aria-busy="true">
      <PenandaMuat teks={daftar ? "Memuat daftar…" : "Memuat halaman…"} />
    </div>
  );
}
