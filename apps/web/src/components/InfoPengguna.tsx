"use client";

/**
 * Info pengguna pada kerangka (sidebar & kepala) + PENJAGA HALAMAN.
 *
 * MODE CONTOH (env Supabase kosong): tampil persis seperti sebelumnya —
 * tautan "Masuk" ke /login, tanpa penjagaan apa pun, agar perilaku
 * berbasis data contoh tidak berubah.
 *
 * MODE SUPABASE:
 * - Menampilkan IDENTITAS pengguna yang login (avatar inisial + nama
 *   + label peran, dari tabel profiles lewat lib/sesi.ts) sebagai
 *   blok paling atas kepala & sidebar, menggantikan teks merek
 *   aplikasi (revisi biru 3 Nov 2026). Blok ini menaut ke /akun;
 *   tombol Keluar HANYA ada di halaman Akun — tidak ada tombol
 *   keluar di kerangka.
 * - PERAN RANGKAP: bila profil punya lebih dari satu peran
 *   (semuaPeran dari lib/sesi.ts), di bawah/samping identitas tampil
 *   pemilih "Peran aktif"; memilih peran lain menyimpannya lewat
 *   aturPeranAktif lalu memuat ulang halaman agar seluruh gerbang
 *   modul & data mengikuti peran aktif yang baru. Label peran yang
 *   tampil di identitas adalah peran AKTIF (profil.peran). Satu
 *   peran: tampil persis seperti semula, tanpa pemilih.
 * - Penjaga halaman sisi klien: halaman selain /login yang dibuka
 *   tanpa sesi aktif diarahkan ke /login; sebaliknya, /login yang
 *   dibuka dengan sesi aktif diarahkan ke beranda. Data sendiri sudah
 *   dijaga RLS di database — penjaga ini murni pengalaman pengguna.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabaseTerhubung } from "@/lib/data/santri";
import { LABEL_PERAN, type Peran } from "@/lib/peran";
import {
  KUNCI_PENANDA_PROFIL_BELUM_DISIAPKAN,
  periksaProfilLogin,
  aturPeranAktif,
  type ProfilLogin,
  type StatusProfil,
} from "@/lib/sesi";
import { Ikon } from "@/components/Ikon";
import AvatarProfil from "@/components/AvatarProfil";

function TautanMasuk({ varian }: { varian: "samping" | "kepala" }) {
  if (varian === "kepala") {
    return (
      <Link href="/login" className="tombol tombol-kecil">
        Masuk
      </Link>
    );
  }
  return (
    <Link href="/login" className="nav-tautan">
      <span className="nav-ikon" aria-hidden="true">
        <Ikon nama="masuk" ukuran={20} />
      </span>
      <span>Masuk</span>
    </Link>
  );
}

/**
 * Pemilih peran aktif untuk pengguna berperan rangkap. Null bila
 * hanya satu peran (tampilan lama tidak berubah). Select sengaja di
 * LUAR tautan identitas agar tidak ada elemen interaktif bersarang.
 */
function PemilihPeranAktif({
  profil,
  varian,
}: {
  profil: ProfilLogin;
  varian: "samping" | "kepala";
}) {
  if (profil.semuaPeran.length <= 1) return null;
  return (
    <label
      style={{
        display: "grid",
        gap: 2,
        minWidth: 0,
        fontSize: 11,
        color: "var(--teks-redup)",
        ...(varian === "kepala" ? { flex: "0 1 auto" } : null),
      }}
    >
      <span>Peran aktif</span>
      <select
        aria-label="Peran aktif"
        value={profil.peran}
        onChange={(e) => {
          const peranBaru = e.target.value as Peran;
          if (
            peranBaru === profil.peran ||
            !profil.semuaPeran.includes(peranBaru)
          ) {
            return;
          }
          aturPeranAktif(peranBaru);
          // Muat ulang penuh: gerbang modul, navigasi, dan data
          // halaman semuanya membaca peran aktif dari awal.
          window.location.reload();
        }}
        style={{
          maxWidth: varian === "kepala" ? 150 : "100%",
          width: varian === "kepala" ? undefined : "100%",
          minHeight: 32,
          padding: "4px 8px",
          borderRadius: 10,
          border: "1px solid var(--masukan)",
          background: "var(--permukaan)",
          color: "var(--teks)",
          fontSize: 12,
        }}
      >
        {profil.semuaPeran.map((peran) => (
          <option key={peran} value={peran}>
            {LABEL_PERAN[peran]}
            {peran === profil.peranUtama ? " (utama)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function InfoPengguna({
  varian,
  onStatusSesi,
}: {
  varian: "samping" | "kepala";
  /** Hanya untuk penampilan awal kerangka; keputusan sesi tetap di sini. */
  onStatusSesi?: (status: StatusProfil["status"]) => void;
}) {
  const modeSupabase = supabaseTerhubung();
  const pathname = usePathname();
  const router = useRouter();
  const [profil, setProfil] = useState<ProfilLogin | null>(null);
  const [cekSelesai, setCekSelesai] = useState(false);
  const [galatSesi, setGalatSesi] = useState(false);
  const [ulang, setUlang] = useState(0);

  useEffect(() => {
    let aktif = true;
    (async () => {
      const hasil = await periksaProfilLogin();
      if (!aktif) return;
      const p = hasil.profil;
      setGalatSesi(hasil.status === "gagal");
      setProfil(p);
      setCekSelesai(true);
      onStatusSesi?.(hasil.status);
      if (!modeSupabase) return;
      if (hasil.status === "gagal") return; // bukan bukti logout
      if (!p && pathname !== "/login") {
        // Ke halaman masuk. Bedakan sebabnya (audit Fase 1): sesi
        // Auth ADA tetapi baris profilnya belum disiapkan → setel
        // penanda agar /login menampilkan pesan khusus "akses belum
        // disiapkan, hubungi admin", bukan pantulan diam tanpa
        // penjelasan. Tanpa sesi sama sekali: masuk biasa.
        if (hasil.status === "belum_profil") {
          try {
            sessionStorage.setItem(KUNCI_PENANDA_PROFIL_BELUM_DISIAPKAN, "1");
          } catch {
            // sessionStorage tidak tersedia — pesan khusus dilewati.
          }
        }
        if (!aktif) return;
        router.replace("/login");
      } else if (p && pathname === "/login") {
        // Sudah masuk tetapi membuka /login: teruskan ke beranda.
        router.replace("/");
      }
    })();
    return () => {
      aktif = false;
    };
  }, [modeSupabase, pathname, router, ulang, onStatusSesi]);

  // Mode contoh: perilaku lama persis (tautan Masuk), kecuali
  // penanda uji profil rangkap contoh sedang aktif.
  if (!modeSupabase && !profil) return <TautanMasuk varian={varian} />;
  // Mode Supabase: tunggu hasil cek sesi agar tidak berkedip.
  if (!cekSelesai) return null;
  if (galatSesi) return <button type="button" className="tombol tombol-sekunder" onClick={() => setUlang(n => n + 1)}>Coba lagi koneksi akun</button>;
  if (!profil) return <TautanMasuk varian={varian} />;

  const rangkap = profil.semuaPeran.length > 1;

  if (varian === "kepala") {
    // Kepala HP: identitas pengguna (avatar + nama tebal + peran
    // kecil) sebagai tautan ke /akun — tanpa tombol keluar.
    // Peran rangkap: pemilih peran aktif di samping identitas.
    const identitas = (
      <Link
        href="/akun"
        className="info-pengguna-kepala"
        aria-current={pathname === "/akun" ? "page" : undefined}
      >
        <AvatarProfil id={profil.id} nama={profil.nama} ukuran="kecil" />
        <span className="info-pengguna-teks">
          <span className="info-pengguna-nama">{profil.nama}</span>
          <span className="info-pengguna-peran">
            {LABEL_PERAN[profil.peran]}
          </span>
        </span>
      </Link>
    );
    if (!rangkap) return identitas;
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          minWidth: 0,
          maxWidth: "100%",
        }}
      >
        {identitas}
        <PemilihPeranAktif profil={profil} varian="kepala" />
      </div>
    );
  }

  // Identitas di dasar sidebar; nama panjang membungkus tanpa
  // menggeser ikon dan avatar. Tautan membuka pengaturan akun.
  // Peran rangkap: pemilih peran aktif di bawah identitas.
  const identitasSamping = (
    <Link
      href="/akun"
      className="info-pengguna-samping"
      aria-current={pathname === "/akun" ? "page" : undefined}
    >
      <AvatarProfil id={profil.id} nama={profil.nama} ukuran="kecil" />
      <span className="profil-sidebar-teks">
        <span className="info-pengguna-nama">{profil.nama}</span>
        <span className="info-pengguna-peran">{LABEL_PERAN[profil.peran]}</span>
      </span>
      <Ikon nama="chevron-kanan" ukuran={16} />
    </Link>
  );
  if (!rangkap) return identitasSamping;
  return (
    <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
      {identitasSamping}
      <PemilihPeranAktif profil={profil} varian="samping" />
    </div>
  );
}
