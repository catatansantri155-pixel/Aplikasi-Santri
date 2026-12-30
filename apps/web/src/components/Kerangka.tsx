"use client";

/**
 * Kerangka ruang kerja: sidebar desktop, bilah identitas ringkas,
 * dan navigasi mobile sesuai peran. Halaman autentikasi memakai
 * ruang penuh; pemeriksaan sesi tetap dijalankan InfoPengguna.
 */
import { useCallback, useState, type ReactNode } from "react";
import Link from "next/link";
import { Ikon } from "@/components/Ikon";
import { usePathname } from "next/navigation";
import InfoPengguna from "@/components/InfoPengguna";
import Logo from "@/components/Logo";
import NavTautan from "@/components/NavTautan";
import LoncengNotifikasi from "@/components/LoncengNotifikasi";
import NavBawah from "@/components/NavBawah";
import { LayarMuatAkses, PenandaMuat } from "@/components/Muat";
import KartuGalat from "@/components/KartuGalat";
import { supabaseTerhubung } from "@/lib/data/santri";
import { PESAN_GALAT_SESI } from "@/lib/jaringan";
import type { StatusProfil } from "@/lib/sesi";

/** Pathname halaman polos tanpa kerangka (pra-sesi / alur akun). */
const PATH_TANPA_KERANGKA = [
  "/login",
  "/sambutan",
  "/daftar",
  "/lupa-sandi",
  "/atur-sandi",
  "/konfirmasi-email",
];

export default function Kerangka({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // Rilis tidak boleh beralih ke akun/data fiksi bila konfigurasi hilang.
  // Mode contoh tetap tersedia untuk pengembangan lokal, bukan pengguna PWA.
  if (process.env.NODE_ENV === "production" && !supabaseTerhubung()) {
    return (
      <main className="layar-muat-akses">
        <KartuGalat pesan="Aplikasi belum dapat terhubung ke layanan. Coba lagi atau hubungi admin." onCobaLagi={() => window.location.reload()} />
      </main>
    );
  }

  if (PATH_TANPA_KERANGKA.includes(pathname)) {
    return <>{children}</>;
  }

  return <RuangKerja pathname={pathname}>{children}</RuangKerja>;
}

/** Jangan buka isi rute baru sebelum sesi rute itu terverifikasi.
 *  Pada perpindahan biasa, navigasi yang sudah sah tetap terlihat;
 *  hanya area konten menampilkan indikator netral. Hasil sesi gagal
 *  atau tanpa profil menutup kerangka (InfoPengguna mengarah ke login).
 */
function RuangKerja({ pathname, children }: { pathname: string; children: ReactNode }) {
  const modeContoh = !supabaseTerhubung();
  const [hasilSesi, setHasilSesi] = useState<{
    pathname: string;
    status: StatusProfil["status"] | "periksa";
  }>({ pathname, status: "periksa" });
  const laporStatusSesi = useCallback((status: StatusProfil["status"]) => {
    setHasilSesi({ pathname, status });
  }, [pathname]);
  const statusAwal = modeContoh ? "siap" : hasilSesi.status === "siap" ? "siap" :
    hasilSesi.pathname === pathname && hasilSesi.status === "gagal" ? "gagal" : "periksa";
  const tampak = statusAwal === "siap";
  const kontenSiap = modeContoh ||
    (hasilSesi.pathname === pathname && hasilSesi.status === "siap");
  const halaman = pathname.split("/")[1] || "beranda";
  const namaHalaman: Record<string, string> = {
    beranda: "Beranda",
    santri: "Data santri",
    kehadiran: "Kehadiran",
    hifzh: "Hifzh",
    diniyyah: "Diniyyah",
    ekstrakurikuler: "Ekstrakurikuler",
    olahraga: "Olahraga",
    catatan: "Catatan",
    laporan: "Laporan",
    admin: "Administrasi",
    akun: "Akun",
    lainnya: "Lainnya",
    kalender: "Kalender Pondok",
    kesehatan: "Kesehatan Santri",
    banner: "Kelola Banner",
    perizinan: "Perizinan Santri",
    keuangan: "Keuangan Santri / SPP",
    informasi: "Informasi pondok",
    notifikasi: "Notifikasi",
  };

  return (
    <>
      {statusAwal === "periksa" && <LayarMuatAkses />}
      {statusAwal === "gagal" && (
        <main className="layar-muat-akses">
          <KartuGalat pesan={PESAN_GALAT_SESI} onCobaLagi={() => window.location.reload()} />
        </main>
      )}
      <div
        className="kerangka"
        data-halaman={halaman}
        aria-hidden={!tampak || undefined}
        inert={!tampak}
        style={tampak ? undefined : { display: "none" }}
      >
        <a className="lewati-konten" href="#konten">
          Lewati ke konten
        </a>
        <aside className="sidebar sidebar-rapi">
          <div className="sidebar-merek">
            <Logo ukuran={30} />
            <span className="sidebar-merek-teks">
              <span className="sidebar-merek-nama">Monitoring Santri</span>
              <span className="sidebar-merek-sub">Marhalah Wustha</span>
            </span>
          </div>
          <nav
            data-panduan="navigasi-pc"
            className="nav-samping"
            aria-label="Navigasi utama"
          >
            <NavTautan />
          </nav>
          <div className="sidebar-footer">
            <InfoPengguna varian="samping" onStatusSesi={laporStatusSesi} />
          </div>
        </aside>

        <div className="kolom-utama">
          <header className="bilah-aplikasi">
            <Link
              href="/"
              className="merek-mobile"
              aria-label="Beranda Monitoring Santri"
            >
              <Logo ukuran={28} />
              <span>
                Aplikasi Santri
                <span className="merek-mobile-sub">Minhajus Sunnah Magelang</span>
              </span>
            </Link>
            <div className="jejak-halaman">
              <span>Ruang kerja</span>
              <Ikon nama="chevron-kanan" ukuran={14} />
              <strong>{namaHalaman[halaman] ?? "Aplikasi Santri"}</strong>
            </div>
            <LoncengNotifikasi />
          </header>
          <main className="konten" id="konten" tabIndex={-1}>
            {kontenSiap ? children : tampak ? <PenandaMuat teks="Memeriksa akses…" /> : null}
          </main>

          <nav
            data-panduan="navigasi-mobile"
            className="nav-bawah"
            aria-label="Navigasi bawah"
          >
            <div className="nav-bawah-dalam">
              <NavBawah />
            </div>
          </nav>
        </div>
      </div>
    </>
  );
}
