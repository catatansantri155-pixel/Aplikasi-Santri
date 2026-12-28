"use client";

/**
 * Daftar tautan navigasi utama (sidebar & navigasi bawah), disaring
 * per peran memakai peta terpusat src/lib/akses.ts.
 *
 * MODE CONTOH (env Supabase kosong): semua tautan tampil persis seperti
 * sebelumnya — perilaku mode contoh tidak berubah.
 *
 * MODE SUPABASE:
 * - Selama profil login belum diketahui, hanya tautan modul yang boleh
 *   dibuka SEMUA peran yang dirender (beranda & santri), agar menu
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

export const TAUTAN_NAV: {
  href: string;
  label: string;
  ikon: NamaIkon;
  modul: KunciModul;
}[] = [
  { href: "/", label: "Beranda", ikon: "beranda", modul: "beranda" },
  { href: "/santri", label: "Santri", ikon: "santri", modul: "santri" },
  { href: "/kehadiran", label: "Kehadiran", ikon: "kehadiran", modul: "kehadiran" },
  { href: "/hifzh", label: "Hifzh", ikon: "hifzh", modul: "hifzh" },
  { href: "/diniyyah", label: "Diniyyah", ikon: "diniyyah", modul: "diniyyah" },
  { href: "/ekstrakurikuler", label: "Ekstrakurikuler", ikon: "bintang", modul: "ekstrakurikuler" },
  { href: "/olahraga", label: "Olahraga", ikon: "olahraga", modul: "olahraga" },
  { href: "/catatan", label: "Catatan", ikon: "catatan", modul: "catatan" },
  { href: "/laporan", label: "Laporan", ikon: "rekap", modul: "laporan" },
  { href: "/admin", label: "Admin", ikon: "perisai", modul: "admin" },
];

export default function NavTautan() {
  const modeContoh = !supabaseTerhubung();
  const pathname = usePathname();
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [cekSelesai, setCekSelesai] = useState(modeContoh);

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

  return (
    <>
      {tautanTampil.map((tautan) => {
        // State aktif (tampilan saja): beranda hanya pada "/" persis,
        // modul lain aktif juga pada halaman turunannya.
        const aktif =
          tautan.href === "/"
            ? pathname === "/"
            : pathname === tautan.href ||
              pathname.startsWith(`${tautan.href}/`);
        return (
          <Link
            key={tautan.href}
            href={tautan.href}
            onClick={() => {
              // Klik modul peran lain: peran aktif ikut berpindah.
              const pemilik = peranPemilikModul(
                profil?.semuaPeran,
                profil?.peran,
                tautan.modul,
              );
              if (pemilik && pemilik !== profil?.peran)
                aturPeranAktif(pemilik);
            }}
            className={`nav-tautan${aktif ? " nav-tautan--aktif" : ""}`}
            aria-current={aktif ? "page" : undefined}
          >
            <span className="nav-ikon" aria-hidden="true">
              <Ikon nama={tautan.ikon} ukuran={20} />
            </span>
            <span>{tautan.label}</span>
          </Link>
        );
      })}
    </>
  );
}
