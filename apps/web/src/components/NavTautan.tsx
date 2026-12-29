"use client";

/**
 * Daftar tautan navigasi utama (sidebar PC), disaring
 * per peran memakai peta terpusat src/lib/akses.ts.
 *
 * MODE CONTOH (env Supabase kosong): semua tautan tampil persis seperti
 * sebelumnya — perilaku mode contoh tidak berubah.
 *
 * MODE SUPABASE:
 * - Selama profil login belum diketahui, hanya tautan modul yang boleh
 *   dibuka SEMUA peran yang dirender, agar menu
 *   terbatas tidak sempat berkedip tampil untuk peran yang dilarang.
 * - Setelah profil diketahui, tautan disaring dengan bolehAksesModul():
 *   menu modul yang tidak berhak dibuka peran itu tidak tampil sama
 *   sekali (halamannya sendiri juga menolak lewat PenjagaModul).
 * - Profil diperiksa ulang pada navigasi serta perubahan Auth, dengan
 *   deduplikasi permintaan aktif di lib/sesi. Hasil request lama
 *   tidak boleh menggantikan profil sesi terbaru.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  bolehAksesModulSemuaPeran,
  modulUntukSemuaPeran,
  peranPemilikModul,
  type KunciModul,
} from "@/lib/akses";
import { supabaseTerhubung } from "@/lib/data/santri";
import { buatKlienBrowser } from "@/lib/supabase/client";
import {
  ambilProfilLogin,
  aturPeranAktif,
  type ProfilLogin,
} from "@/lib/sesi";
import { Ikon, type NamaIkon } from "@/components/Ikon";

type KelompokNav = "utama" | "akademik" | "pondok" | "kelola";
type TautanNav = { href: string; label: string; ikon: NamaIkon; modul: KunciModul; kelompok: KelompokNav };

const KELOMPOK_NAV: { kunci: KelompokNav; label: string }[] = [
  { kunci: "utama", label: "Menu utama" },
  { kunci: "akademik", label: "Pembelajaran" },
  { kunci: "pondok", label: "Layanan pondok" },
  { kunci: "kelola", label: "Pengelolaan" },
];

// Katalog sidebar PC: pertahankan tautan, label, dan hak akses sebelumnya.
// Susunan visual dikelompokkan; navigasi bawah HP tidak diubah.
export const TAUTAN_NAV: TautanNav[] = [
  { href: "/", label: "Beranda", ikon: "beranda", modul: "beranda", kelompok: "utama" },
  { href: "/santri", label: "Santri", ikon: "santri", modul: "santri", kelompok: "utama" },
  { href: "/laporan", label: "Laporan", ikon: "rekap", modul: "laporan", kelompok: "utama" },
  { href: "/kehadiran", label: "Kehadiran", ikon: "kehadiran", modul: "kehadiran", kelompok: "akademik" },
  { href: "/hifzh", label: "Hifzh", ikon: "hifzh", modul: "hifzh", kelompok: "akademik" },
  { href: "/diniyyah", label: "Diniyyah", ikon: "diniyyah", modul: "diniyyah", kelompok: "akademik" },
  { href: "/ekstrakurikuler", label: "Ekstrakurikuler", ikon: "bintang", modul: "ekstrakurikuler", kelompok: "akademik" },
  { href: "/catatan", label: "Catatan", ikon: "catatan", modul: "catatan", kelompok: "pondok" },
  { href: "/olahraga", label: "Olahraga", ikon: "olahraga", modul: "olahraga", kelompok: "pondok" },
  { href: "/admin", label: "Admin", ikon: "perisai", modul: "admin", kelompok: "kelola" },
];

export default function NavTautan() {
  const modeContoh = !supabaseTerhubung();
  const pathname = usePathname();
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [cekSelesai, setCekSelesai] = useState(modeContoh);
  const [cari, setCari] = useState("");

  useEffect(() => {
    if (modeContoh) {
      // Mode contoh biasa: semua tautan. Penanda profil contoh
      // rangkap/satu peran aktif: saring gabungan seperti produksi.
      let hidup = true;
      ambilProfilLogin().then((p) => {
        if (hidup && p) {
          setProfil(p);
        }
      });
      return () => {
        hidup = false;
      };
    }
    let aktif = true;
    const supabase = buatKlienBrowser();

    let urutan = 0;
    const periksaSesi = async () => {
      const n = ++urutan;
      const p = await ambilProfilLogin();
      if (!aktif || n !== urutan) return;
      setProfil(p);
      setCekSelesai(true);
    };

    void periksaSesi();
    // Masuk/keluar dari komponen lain memicu navigasi (sudah tercakup
    // pemeriksaan per-pathname di atas); langganan ini pengaman ekstra
    // untuk peristiwa auth yang terjadi tanpa perpindahan halaman.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((peristiwa) => {
      if (
        peristiwa === "SIGNED_IN" ||
        peristiwa === "SIGNED_OUT" ||
        peristiwa === "USER_UPDATED"
      ) {
        if (peristiwa === "SIGNED_OUT") {
          ++urutan;
          setProfil(null);
          setCekSelesai(true);
        } else {
          // Jangan menjalankan operasi Auth lain di dalam callback lock SDK.
          setTimeout(() => { if (aktif) void periksaSesi(); }, 0);
        }
      }
    });
    return () => {
      aktif = false;
      subscription.unsubscribe();
    };
  }, [modeContoh, pathname]);

  const tautanTampil = TAUTAN_NAV.filter((tautan) => {
    if (modeContoh && !profil) return true;
    if (!cekSelesai || !profil) {
      // Profil belum diketahui: tampilkan hanya yang aman untuk semua.
      return modulUntukSemuaPeran(tautan.modul);
    }
    // Menu gabungan: modul semua peran yang dimiliki tampil.
    return bolehAksesModulSemuaPeran(profil.semuaPeran, tautan.modul);
  });
  const kataCari = cari.trim().toLocaleLowerCase("id-ID");
  const hasil = tautanTampil.filter(tautan => !kataCari ||
    (tautan.label + " " + tautan.href).toLocaleLowerCase("id-ID").includes(kataCari)
  );

  return (
    <>
      <div className="sidebar-pencarian">
        <Ikon nama="cari" ukuran={16} tebal={1.8} />
        <input
          type="search"
          aria-label="Cari menu"
          placeholder="Cari menu..."
          value={cari}
          onChange={e => setCari(e.target.value)}
        />
        {cari && (
          <button type="button" aria-label="Hapus pencarian menu" onClick={() => setCari("")}>
            <Ikon nama="tutup" ukuran={14} tebal={1.8} />
          </button>
        )}
      </div>
      <div className="sidebar-daftar">
        {KELOMPOK_NAV.map(kelompok => {
          const tautanKelompok = hasil.filter(tautan => tautan.kelompok === kelompok.kunci);
          if (!tautanKelompok.length) return null;
          return (
            <section className="sidebar-kelompok" key={kelompok.kunci} aria-label={kelompok.label}>
              {kelompok.kunci !== "utama" && <h2 className="sidebar-judul-kelompok">{kelompok.label}</h2>}
              {tautanKelompok.map(tautan => {
                const aktif = tautan.href === "/" ? pathname === "/" :
                  pathname === tautan.href || pathname.startsWith(`${tautan.href}/`);
                return (
                  <Link
                    key={tautan.href}
                    href={tautan.href}
                    onClick={() => {
                      const pemilik = peranPemilikModul(profil?.semuaPeran, profil?.peran, tautan.modul);
                      if (pemilik && pemilik !== profil?.peran) aturPeranAktif(pemilik);
                      setCari("");
                    }}
                    className={`nav-tautan${aktif ? " nav-tautan--aktif" : ""}`}
                    aria-current={aktif ? "page" : undefined}
                  >
                    <span className="nav-ikon" aria-hidden="true">
                      <Ikon nama={tautan.ikon} ukuran={17} tebal={1.65} varian="navigasi" />
                    </span>
                    <span className="nav-tautan-label">{tautan.label}</span>
                  </Link>
                );
              })}
            </section>
          );
        })}
        {hasil.length === 0 && <p className="sidebar-hasil-kosong" role="status">Tidak ada menu yang cocok.</p>}
      </div>
    </>
  );
}
