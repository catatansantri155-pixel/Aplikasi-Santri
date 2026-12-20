"use client";
import { PenandaMuat } from "@/components/Muat";

/**
 * PENJAGA PER HALAMAN MODUL — gerbang tampilan berdasarkan peran,
 * memakai peta terpusat src/lib/akses.ts.
 *
 * MODE CONTOH (env Supabase kosong): children dirender apa adanya —
 * perilaku mode contoh tidak berubah sama sekali.
 *
 * MODE SUPABASE:
 * - Selama profil login belum termuat, isi modul TIDAK dirender
 *   (hanya penanda memuat), agar form/isi terbatas tidak berkedip.
 * - Bila tidak ada sesi/profil, dirender kosong: penjaga kerangka
 *   (InfoPengguna) sedang mengarahkan pengguna ke /login.
 * - Bila peran tidak berhak atas modul ini, yang tampil hanya kartu
 *   pesan penolakan — form dan isi modul tidak dirender sama sekali,
 *   termasuk saat modul dibuka lewat URL langsung.
 * - Bila berhak, children dirender normal.
 *
 * Gerbang ini level tampilan; penegakan sesungguhnya tetap RLS.
 */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  PESAN_TIDAK_ADA_AKSES,
  bolehAksesModulSemuaPeran,
  peranPemilikModul,
  type KunciModul,
} from "@/lib/akses";
import { supabaseTerhubung } from "@/lib/data/santri";
import { LABEL_PERAN } from "@/lib/peran";
import {
  ambilProfilLogin,
  aturPeranAktif,
  type ProfilLogin,
} from "@/lib/sesi";

export default function PenjagaModul({
  modul,
  children,
}: {
  modul: KunciModul;
  children: ReactNode;
}) {
  const modeContoh = !supabaseTerhubung();
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [cekSelesai, setCekSelesai] = useState(modeContoh);

  useEffect(() => {
    if (modeContoh) return;
    let aktif = true;
    (async () => {
      const p = await ambilProfilLogin();
      if (!aktif) return;
      // Modul milik peran lain yang dimiliki (menu gabungan / URL
      // langsung): peran aktif berpindah ke pemiliknya lalu halaman
      // dimuat ulang agar isi modul membaca peran yang benar.
      const pemilik = p
        ? peranPemilikModul(p.semuaPeran, p.peran, modul)
        : null;
      if (p && pemilik && pemilik !== p.peran) {
        aturPeranAktif(pemilik);
        window.location.reload();
        return;
      }
      setProfil(p);
      setCekSelesai(true);
    })();
    return () => {
      aktif = false;
    };
  }, [modeContoh, modul]);

  if (modeContoh) return <>{children}</>;
  if (!cekSelesai) {
    return <PenandaMuat teks="Memeriksa akses…" />;
  }
  if (!profil) {
    // Tanpa sesi/profil: InfoPengguna mengarahkan ke /login; jangan
    // merender isi modul apa pun di sela pengalihan itu.
    return null;
  }
  if (!bolehAksesModulSemuaPeran(profil.semuaPeran, modul)) {
    return (
      <section className="kartu">
        <h2>Akses dibatasi</h2>
        <p>
          {PESAN_TIDAK_ADA_AKSES} Anda masuk sebagai{" "}
          <strong>{LABEL_PERAN[profil.peran]}</strong> ({profil.nama}).
        </p>
        <Link href="/" className="tombol tombol-sekunder">
          Kembali ke beranda
        </Link>
      </section>
    );
  }
  return <>{children}</>;
}
