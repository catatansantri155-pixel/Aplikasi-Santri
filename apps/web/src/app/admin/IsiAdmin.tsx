"use client";
import TombolLaporan from "@/components/TombolLaporan";
import PilihCari from "@/components/PilihCari";
import { daftarSantriLaporan } from "@/lib/laporan-bagian";
import { bagian, csvLaporan, namaFileLaporan, simpanUnduhan, type DokumenLaporan } from "@/lib/laporan-unduh";
import ui from "../akun-admin-ui.module.css";
import { RangkaKartu, Putaran } from "@/components/Muat";

/**
 * Isi Panel Admin (komponen klien) — kelola data induk, KHUSUS
 * admin. Dipecah menjadi tab pada audit Fase 3 (Santri · Semester ·
 * Wali) dan ditambah tab Akun pada 4 Nov 2026. Tab aktif datang dari
 * query URL (?tab=) yang dibaca page.tsx (komponen server) — pola
 * halaman Laporan.
 * 1) Santri: daftar semua santri per kelas (termasuk nonaktif),
 *    tambah, ubah nama / nama ayah-wali / kelas, aktif/nonaktifkan.
 * 2) Semester: daftar semester lengkap + buat baru, ubah nama /
 *    jenis / tahun ajaran / rentang tanggal, dan hapus (berkonfirmasi;
 *    semester yang sudah dipakai nilai ujian ditolak database agar
 *    riwayat nilai tetap utuh). Skema TIDAK punya kolom penanda
 *    aktif — lencana keadaan semester di sini diturunkan dari
 *    rentang tanggalnya (lihat catatan di halaman).
 * 3) Tautan Wali: akun berperan wali dari tabel profiles, santri
 *    yang tertaut kepadanya, tambah & lepas tautan. Akun wali kini
 *    dibuat lewat tab Akun di panel ini atau didaftarkan sendiri
 *    oleh wali di halaman /daftar — bukan lagi panel Supabase.
 * 4) Akun: pembuatan akun staf (pengajar hifzh/diniyyah/
 *    ekstrakurikuler, musyrif; wali bila perlu) oleh admin lewat
 *    route server, dan pengaturan PERAN RANGKAP pengajar
 *    (profiles.peran_tambahan, lib/data/peran-rangkap.ts) agar satu
 *    akun dapat memegang beberapa peran pengajar dan memilih peran
 *    aktifnya di kerangka.
 *    /api/admin/buat-akun (kunci layanan Supabase di env server).
 *    Kredensial hasil pembuatan punya tombol Salin untuk surel dan
 *    kata sandi, dan — perintah user 21 Nov 2026 — route mencatat
 *    email + kata sandi AWAL ke tabel arsip_kredensial; bagian
 *    "Arsip Kredensial" di tab ini memuat daftarnya (salin / hapus),
 *    khusus admin (RLS hanya admin). Bila kunci layanan belum
 *    dipasang, tab menampilkan pesan fitur belum aktif (501).
 *
 * Gerbang peran: PenjagaModul modul "admin" (src/lib/akses.ts) —
 * hanya admin yang melihat isi halaman ini, termasuk lewat URL
 * langsung; penegakan asli tetap RLS (tulis santri / semester /
 * wali_santri khusus admin di database).
 *
 * Selama env Supabase belum terisi, semua berjalan di atas DATA
 * CONTOH FIKSI (gudang contoh di memori) dan halaman menandainya.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PenandaTahap from "@/components/PenandaTahap";
import KartuGalat from "@/components/KartuGalat";
import AvatarInisial from "@/components/AvatarInisial";
import { Ikon, LingkaranIkon, type NamaIkon } from "@/components/Ikon";
import { LABEL_PERAN, PERAN, type Peran } from "@/lib/peran";
import { buatKlienBrowser } from "@/lib/supabase/client";
import { supabaseTerhubung } from "@/lib/data/santri";
import {
  ambilProfilSaya,
  type ProfilSaya,
} from "@/lib/data/kehadiran";
import {
  ambilAkunWali,
  ambilKelasAdmin,
  ambilSemesterAdmin,
  ambilSemuaSantriAdmin,
  ambilTautanWali,
  aturStatusAktifSantriAdmin,
  hapusSemesterAdmin,
  hapusTautanWali,
  statusSemester,
  tambahSantriAdmin,
  tambahSemesterAdmin,
  tambahTautanWali,
  ubahSantriAdmin,
  ubahSemesterAdmin,
  LABEL_SEMESTER,
  LABEL_STATUS_SEMESTER,
  type AkunWali,
  type JenisSemester,
  type KelasRingkasan,
  type Santri,
  type SemesterLengkap,
  type TautanWali,
} from "@/lib/data/admin";
import {
  ambilAntreanWhatsapp,
  ambilNomorWali,
  hitungPenerimaRekapWhatsapp,
  kirimRekapWhatsapp,
  ambilSaklarWhatsapp,
  aturSaklarWhatsapp,
  samarkanNomor,
  simpanNomorWali,
  LABEL_JENIS_WHATSAPP,
  LABEL_STATUS_WHATSAPP,
  type AntreanWhatsapp,
} from "@/lib/data/whatsapp";
import {
  PERAN_TAMBAHAN_BOLEH,
  ambilAkunStafPeranRangkap,
  ambilPenautanPengajarKelas,
  simpanPenautanPengajarKelas,
  simpanPeranTambahan,
  type AkunStafPeranRangkap,
  type PeranTambahan,
} from "@/lib/data/peran-rangkap";
import BagianJadwal from "./BagianJadwal";
import {
  ambilArsipKredensial,
  hapusArsipKredensial,
  type ArsipKredensial,
} from "@/lib/data/arsip-kredensial";

/** "1 Jul 2026" dari tanggal ISO YYYY-MM-DD (gaya ringkas beranda). */
function formatTanggalSingkat(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "21 Nov 2026, 14.05" dari timestamptz ISO (waktu catat arsip). */
function formatTanggalWaktu(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Tombol salin kecil untuk kredensial (surel / kata sandi): menyalin
 * teks ke papan klip dan memberi umpan balik singkat "Tersalin".
 */
function TombolSalin({ teks, label }: { teks: string; label: string }) {
  const [tersalin, setTersalin] = useState(false);
  const [gagal, setGagal] = useState(false);
  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      setGagal(false);
      setTersalin(true);
      window.setTimeout(() => setTersalin(false), 1600);
    } catch {
      // Papan klip tidak tersedia (izin/konteks) — teks tetap terlihat
      // di layar untuk disalin manual; jangan tampilkan galat.
      setTersalin(false);
      setGagal(true);
    }
  }
  return (
    <span className={ui.copyControl}>
    <button
      type="button"
      className="tombol tombol-kecil tombol-sekunder"
      onClick={() => void salin()}
      aria-label={`Salin ${label}`}
    >
      {tersalin ? "Tersalin" : "Salin"}
    </button>
    {gagal && <small role="status">Gagal menyalin. Salin manual setelah menampilkan teks.</small>}
    </span>
  );
}

/** Kata sandi awal tidak ditampilkan sebelum admin meminta. */
function KredensialSandi({ sandi, label }: { sandi: string; label: string }) {
  const [terlihat, setTerlihat] = useState(false);
  return (
    <div className={ui.credential}>
      <div className={ui.credentialValue}>
        <small>{label}</small>
        <strong>{terlihat ? sandi : "••••••••••••"}</strong>
      </div>
      <div className={ui.actions}>
        <button type="button" className="tombol tombol-sekunder" aria-pressed={terlihat} onClick={() => setTerlihat(v => !v)}>
          <Ikon nama={terlihat ? "mata-silang" : "mata"} ukuran={17} /> {terlihat ? "Sembunyikan" : "Tampilkan"}
        </button>
        <TombolSalin teks={sandi} label={label.toLowerCase()} />
      </div>
    </div>
  );
}

export type TabAdmin = "santri" | "semester" | "jadwal" | "wali" | "akun";

const DAFTAR_TAB_ADMIN: { kunci: TabAdmin; label: string; href: string; ikon: NamaIkon }[] = [
  { kunci: "santri", label: "Santri", href: "/admin", ikon: "santri" },
  { kunci: "semester", label: "Semester", href: "/admin?tab=semester", ikon: "kalender" },
  { kunci: "jadwal", label: "Jadwal", href: "/admin?tab=jadwal", ikon: "jam" },
  { kunci: "wali", label: "Wali", href: "/admin?tab=wali", ikon: "akun" },
  { kunci: "akun", label: "Akun", href: "/admin?tab=akun", ikon: "gembok" },
];

/**
 * Sub-halaman tab Akun (perintah user 21 Des 2026): tab Akun dulu
 * satu halaman panjang berisi empat bagian bertumpuk; kini tab Akun
 * menampilkan menu pilihan dan tiap pilihan halaman sendiri lewat
 * query ?tab=akun&bagian=... — pola query yang sama dengan tab.
 */
export type BagianAkun =
  | "menu"
  | "buat"
  | "peran"
  | "guru"
  | "orangtua"
  | "kelas"
  | "arsip";

const DAFTAR_BAGIAN_AKUN: {
  kunci: Exclude<BagianAkun, "menu">;
  label: string;
  keterangan: string;
  href: string;
  ikon: NamaIkon;
}[] = [
  {
    kunci: "buat",
    label: "Membuat Akun",
    keterangan: "Buat akun pengajar, musyrif, dan orang tua/wali",
    href: "/admin?tab=akun&bagian=buat",
    ikon: "akun",
  },
  {
    kunci: "peran",
    label: "Peran Guru",
    keterangan: "Peran rangkap: satu akun memegang beberapa peran",
    href: "/admin?tab=akun&bagian=peran",
    ikon: "lapisan",
  },
  {
    kunci: "guru",
    label: "Akun Guru",
    keterangan: "Unduh, slip PDF, salin teks, dan reset sandi guru",
    href: "/admin?tab=akun&bagian=guru",
    ikon: "diniyyah",
  },
  {
    kunci: "orangtua",
    label: "Penautan Orang Tua",
    keterangan: "Tautkan akun orang tua/wali ke santri anaknya",
    href: "/admin?tab=akun&bagian=orangtua",
    ikon: "hati",
  },
  {
    kunci: "kelas",
    label: "Penautan Pengajar–Kelas",
    keterangan: "Tautkan pengajar ke kelasnya per peran",
    href: "/admin?tab=akun&bagian=kelas",
    ikon: "santri",
  },
  {
    kunci: "arsip",
    label: "Arsip Kredensial",
    keterangan: "Email dan kata sandi awal akun yang dibuat admin",
    href: "/admin?tab=akun&bagian=arsip",
    ikon: "gembok",
  },
];

/** Peran yang dapat dibuatkan akun oleh admin dari tab Akun. */
const PERAN_AKUN_BARU = [
  "pengajar_hifzh",
  "pengajar_diniyyah",
  "pengajar_ekstrakurikuler",
  "musyrif",
  "wali",
] as const;
type PeranAkunBaru = (typeof PERAN_AKUN_BARU)[number];

export default function IsiHalamanAdmin({
  tab,
  bagianAkun = "menu",
}: {
  tab: TabAdmin;
  bagianAkun?: BagianAkun;
}) {
  const [, setProfil] = useState<ProfilSaya | null>(null);
  const [daftarKelas, setDaftarKelas] = useState<KelasRingkasan[]>([]);
  const [semuaSantri, setSemuaSantri] = useState<Santri[]>([]);
  const [daftarSemester, setDaftarSemester] = useState<SemesterLengkap[]>([]);
  const [daftarWali, setDaftarWali] = useState<AkunWali[]>([]);
  const [daftarTautan, setDaftarTautan] = useState<TautanWali[]>([]);
  const [sumberContoh, setSumberContoh] = useState(false);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [cariSantri, setCariSantri] = useState("");
  const [filterKelas, setFilterKelas] = useState("semua");
  const [filterStatus, setFilterStatus] = useState("semua");
  const [cariWali, setCariWali] = useState("");
  const [cariArsip, setCariArsip] = useState("");
  const [memuatArsip, setMemuatArsip] = useState(true);

  // Formulir tambah santri
  const [namaBaru, setNamaBaru] = useState("");
  const [ayahBaru, setAyahBaru] = useState("");
  const [kelasBaruId, setKelasBaruId] = useState("");
  const [pesanSantri, setPesanSantri] = useState<string | null>(null);
  const [sedangSimpanSantri, setSedangSimpanSantri] = useState(false);

  // Formulir ubah santri (satu baris pada satu waktu)
  const [editId, setEditId] = useState<string | null>(null);
  const [namaEdit, setNamaEdit] = useState("");
  const [ayahEdit, setAyahEdit] = useState("");
  const [kelasEditId, setKelasEditId] = useState("");

  // Formulir semester baru
  const [namaSemester, setNamaSemester] = useState("");
  const [jenisSemester, setJenisSemester] = useState<JenisSemester>("gasal");
  const [tahunAjaran, setTahunAjaran] = useState("");
  const [tanggalMulai, setTanggalMulai] = useState("");
  const [tanggalSelesai, setTanggalSelesai] = useState("");
  const [pesanSemester, setPesanSemester] = useState<string | null>(null);
  const [sedangSimpanSemester, setSedangSimpanSemester] = useState(false);

  // Formulir ubah semester (satu baris pada satu waktu)
  const [editSemesterId, setEditSemesterId] = useState<string | null>(null);
  const [namaSemesterEdit, setNamaSemesterEdit] = useState("");
  const [jenisSemesterEdit, setJenisSemesterEdit] =
    useState<JenisSemester>("gasal");
  const [tahunAjaranEdit, setTahunAjaranEdit] = useState("");
  const [tanggalMulaiEdit, setTanggalMulaiEdit] = useState("");
  const [tanggalSelesaiEdit, setTanggalSelesaiEdit] = useState("");

  // Formulir tautan wali
  const [waliPilih, setWaliPilih] = useState("");
  const [santriPilih, setSantriPilih] = useState("");
  const [pesanTautan, setPesanTautan] = useState<string | null>(null);
  const [sedangSimpanTautan, setSedangSimpanTautan] = useState(false);

  // Laporan WhatsApp ke wali (tab Wali) — dimuat terpisah agar
  // kegagalannya (mis. migrasi WhatsApp belum dijalankan) tidak
  // menggagalkan panel.
  const [saklarWhatsapp, setSaklarWhatsapp] = useState(false);
  const [nomorWali, setNomorWali] = useState<Record<string, string>>({});
  const [nomorEdit, setNomorEdit] = useState<Record<string, string>>({});
  const [antreanWhatsapp, setAntreanWhatsapp] = useState<AntreanWhatsapp[]>([]);
  const [galatWhatsapp, setGalatWhatsapp] = useState<string | null>(null);
  const [pesanWhatsapp, setPesanWhatsapp] = useState<string | null>(null);
  const [sedangSimpanWhatsapp, setSedangSimpanWhatsapp] = useState(false);
  // Rekap keseluruhan WhatsApp (pekan/bulan/rentang bebas)
  const [rentangRekap, setRentangRekap] = useState<"pekan" | "bulan" | "bebas">("pekan");
  const [mulaiRekap, setMulaiRekap] = useState("");
  const [selesaiRekap, setSelesaiRekap] = useState("");
  const [santriRekap, setSantriRekap] = useState("semua");
  const [konfirmasiRekap, setKonfirmasiRekap] = useState<string | null>(null);
  const [sedangKirimRekap, setSedangKirimRekap] = useState(false);

  const muatWhatsapp = useCallback(async () => {
    try {
      const [saklarHasil, nomorHasil, antreanHasil] = await Promise.all([
        ambilSaklarWhatsapp(),
        ambilNomorWali(),
        ambilAntreanWhatsapp(),
      ]);
      setSaklarWhatsapp(saklarHasil.data);
      const peta: Record<string, string> = {};
      for (const n of nomorHasil.data) peta[n.profileId] = n.nomor;
      setNomorWali(peta);
      setNomorEdit(peta);
      setAntreanWhatsapp(antreanHasil.data);
      setGalatWhatsapp(null);
    } catch (e: unknown) {
      setGalatWhatsapp(
        e instanceof Error ? e.message : "Data WhatsApp belum dapat dimuat.",
      );
    }
  }, []);

  async function tanganiSaklarWhatsapp(aktif: boolean) {
    setSedangSimpanWhatsapp(true);
    setPesanWhatsapp(null);
    try {
      const hasil = await aturSaklarWhatsapp(aktif);
      setSaklarWhatsapp(hasil.data);
      setPesanWhatsapp(
        hasil.data
          ? "Laporan WhatsApp dinyalakan. Semua laporan berikutnya (setoran, kehadiran, perizinan, penilaian, tagihan, dan lainnya) akan diantrekan untuk wali yang punya nomor."
          : "Laporan WhatsApp dimatikan. Tidak ada antrean baru yang dibuat.",
      );
    } catch (e: unknown) {
      setPesanWhatsapp(
        e instanceof Error ? e.message : "Gagal mengubah saklar WhatsApp.",
      );
    } finally {
      setSedangSimpanWhatsapp(false);
    }
  }

  async function tanganiSimpanNomor(waliId: string, namaWali: string) {
    setSedangSimpanWhatsapp(true);
    setPesanWhatsapp(null);
    try {
      const hasil = await simpanNomorWali(waliId, nomorEdit[waliId] ?? "");
      setNomorWali((lama) => {
        const baru = { ...lama };
        if (hasil.data) baru[waliId] = hasil.data.nomor;
        else delete baru[waliId];
        return baru;
      });
      setNomorEdit((lama) => ({
        ...lama,
        [waliId]: hasil.data?.nomor ?? "",
      }));
      setPesanWhatsapp(
        hasil.data
          ? `Nomor WhatsApp ${namaWali} tersimpan.`
          : `Nomor WhatsApp ${namaWali} dikosongkan.`,
      );
    } catch (e: unknown) {
      setPesanWhatsapp(
        e instanceof Error ? e.message : "Gagal menyimpan nomor WhatsApp.",
      );
    } finally {
      setSedangSimpanWhatsapp(false);
    }
  }


  function rentangTanggalRekap(): { mulai: string; selesai: string } | null {
    const kini = new Date();
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (rentangRekap === "pekan") {
      const mulai = new Date(kini);
      mulai.setDate(kini.getDate() - 6);
      return { mulai: iso(mulai), selesai: iso(kini) };
    }
    if (rentangRekap === "bulan") {
      return {
        mulai: iso(new Date(kini.getFullYear(), kini.getMonth(), 1)),
        selesai: iso(kini),
      };
    }
    if (!mulaiRekap || !selesaiRekap || selesaiRekap < mulaiRekap) return null;
    return { mulai: mulaiRekap, selesai: selesaiRekap };
  }

  async function tanganiKirimRekap() {
    const rentang = rentangTanggalRekap();
    if (!rentang) {
      setPesanWhatsapp("Isi tanggal mulai dan selesai rekap dengan benar.");
      return;
    }
    const santriId = santriRekap === "semua" ? null : santriRekap;
    setSedangKirimRekap(true);
    setPesanWhatsapp(null);
    try {
      if (!konfirmasiRekap) {
        const penerima = await hitungPenerimaRekapWhatsapp(santriId);
        if (penerima.data === 0) {
          setPesanWhatsapp(
            "Tidak ada penerima: belum ada wali bernomor WhatsApp untuk pilihan ini.",
          );
          return;
        }
        setKonfirmasiRekap(
          `Rekap ${formatTanggalSingkat(rentang.mulai)} s.d. ${formatTanggalSingkat(rentang.selesai)} akan diantrekan ke ${penerima.data} pesan WhatsApp wali. Klik "Ya, kirim rekap" untuk melanjutkan.`,
        );
        return;
      }
      const hasil = await kirimRekapWhatsapp(rentang.mulai, rentang.selesai, santriId);
      setKonfirmasiRekap(null);
      setPesanWhatsapp(
        `${hasil.data} pesan rekap keseluruhan diantrekan dan akan dikirim bertahap oleh server pondok.`,
      );
      await muatWhatsapp();
    } catch (e: unknown) {
      setPesanWhatsapp(
        e instanceof Error ? e.message : "Gagal mengirim rekap WhatsApp.",
      );
    } finally {
      setSedangKirimRekap(false);
    }
  }

  // Formulir buat akun (tab Akun)
  const [namaAkun, setNamaAkun] = useState("");
  const [emailAkun, setEmailAkun] = useState("");
  const [peranAkun, setPeranAkun] = useState<PeranAkunBaru>("pengajar_hifzh");
  const [pesanAkun, setPesanAkun] = useState<string | null>(null);
  const [akunBelumAktif, setAkunBelumAktif] = useState(false);
  const [hasilAkun, setHasilAkun] = useState<{
    email: string;
    kataSandiSementara: string;
    /** Apakah route berhasil mencatat kredensial ini ke arsip. */
    arsipTercatat: boolean;
  } | null>(null);
  const [sedangBuatAkun, setSedangBuatAkun] = useState(false);

  // Arsip kredensial (tab Akun) — dimuat terpisah agar kegagalannya
  // (mis. migrasi arsip belum dijalankan) tidak menggagalkan panel.
  const [daftarArsip, setDaftarArsip] = useState<ArsipKredensial[]>([]);
  const [galatArsip, setGalatArsip] = useState<string | null>(null);
  const [pesanArsip, setPesanArsip] = useState<string | null>(null);

  const muatArsip = useCallback(async () => {
    setMemuatArsip(true);
    try {
      const hasil = await ambilArsipKredensial();
      setDaftarArsip(hasil.data);
      setGalatArsip(null);
      if (hasil.sumberContoh) setSumberContoh(true);
    } catch (e: unknown) {
      setGalatArsip(
        e instanceof Error
          ? e.message
          : "Arsip kredensial belum dapat dimuat.",
      );
    } finally {
      setMemuatArsip(false);
    }
  }, []);

  // Unduh akun guru (tab Akun): daftar email + sandi tercatat untuk
  // dibagikan admin tanpa manual satu-satu (perintah user 20 Des 2026).
  interface AkunGuru { id: string; nama: string; peran: string; email: string; sandi: string | null }
  const [daftarGuru, setDaftarGuru] = useState<AkunGuru[]>([]);
  const [galatGuru, setGalatGuru] = useState<string | null>(null);
  const [pesanGuru, setPesanGuru] = useState<string | null>(null);
  const [sedangUnduhGuru, setSedangUnduhGuru] = useState<"csv" | "pdf" | null>(null);
  const [resetGuruId, setResetGuruId] = useState<string | null>(null);

  const tokenAdmin = useCallback(async (): Promise<string | null> => {
    const supabase = buatKlienBrowser();
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  }, []);

  const muatGuru = useCallback(async () => {
    if (!supabaseTerhubung()) {
      // Mode contoh: daftar guru dari arsip contoh.
      try {
        const hasil = await ambilArsipKredensial();
        setDaftarGuru(hasil.data.map((a) => ({ id: a.id, nama: a.nama, peran: a.peran, email: a.email, sandi: a.sandi })));
        setGalatGuru(null);
      } catch { setGalatGuru("Daftar akun guru contoh belum dapat dimuat."); }
      return;
    }
    try {
      const token = await tokenAdmin();
      if (!token) { setGalatGuru("Sesi admin tidak ditemukan. Masuk kembali, lalu coba lagi."); return; }
      const respons = await fetch("/api/admin/akun-guru", { headers: { Authorization: `Bearer ${token}` } });
      const data: { guru?: AkunGuru[]; error?: string } = await respons.json().catch(() => ({}));
      if (!respons.ok) { setGalatGuru(data.error ?? "Daftar akun guru belum dapat dimuat."); return; }
      setDaftarGuru(Array.isArray(data.guru) ? data.guru : []);
      setGalatGuru(null);
    } catch { setGalatGuru("Gagal menghubungi server. Coba lagi beberapa saat lagi."); }
  }, [tokenAdmin]);

  function dokumenGuru(): DokumenLaporan {
    const alamat = typeof window !== "undefined" ? window.location.origin : "";
    return {
      judul: "Akun Guru — Email dan Kata Sandi",
      cakupan: "Khusus Admin Utama · simpan aman, jangan sebarkan",
      contoh: sumberContoh,
      catatan: `Alamat aplikasi: ${alamat} · Kata sandi adalah sandi awal/terakhir direset admin; guru yang mengganti sandinya sendiri tidak tercatat di sini. Baris bertanda perlu reset belum punya catatan sandi.`,
      bagian: [bagian("Akun guru", ["Nama", "Peran", "Email", "Kata sandi", "Alamat aplikasi"],
        daftarGuru.map((g) => [g.nama, (LABEL_PERAN as Record<string, string>)[g.peran] ?? g.peran, g.email || "—",
          g.sandi ?? "Perlu reset — belum ada catatan sandi", alamat]))],
    };
  }

  async function unduhGuru(format: "csv" | "pdf") {
    if (!daftarGuru.length || sedangUnduhGuru) return;
    setSedangUnduhGuru(format); setPesanGuru(null);
    try {
      const d = dokumenGuru();
      const blob = format === "csv"
        ? new Blob([csvLaporan(d)], { type: "text/csv;charset=utf-8" })
        : await (await import("@/lib/laporan-pdf")).pdfLaporan(d);
      simpanUnduhan(blob, namaFileLaporan(d.judul, format));
      setPesanGuru(`File ${format.toUpperCase()} akun guru siap diunduh. Simpan di tempat aman.`);
    } catch (e: unknown) {
      setPesanGuru(e instanceof Error ? e.message : "Unduhan gagal dibuat. Coba lagi.");
    } finally { setSedangUnduhGuru(null); }
  }

  // Slip per guru + salin teks (perintah user 20 Des 2026): berkas
  // gabungan tetap untuk arsip admin; yang dibagikan ke guru adalah
  // slip akunnya sendiri saja, agar kata sandi guru lain tidak ikut
  // tersebar.
  const [slipGuruId, setSlipGuruId] = useState<string | null>(null);

  function dokumenSlipGuru(g: AkunGuru): DokumenLaporan {
    const alamat = typeof window !== "undefined" ? window.location.origin : "";
    return {
      judul: `Slip Akun Guru — ${g.nama}`,
      cakupan: "Khusus guru yang bersangkutan · jangan diteruskan",
      contoh: sumberContoh,
      catatan: "Simpan slip ini di tempat aman. Kata sandi adalah sandi awal/terakhir direset admin; ganti kata sandi Anda sendiri sesudah masuk pertama kali.",
      bagian: [bagian("Akun Anda", ["Keterangan", "Isi"], [
        ["Nama", g.nama],
        ["Peran", (LABEL_PERAN as Record<string, string>)[g.peran] ?? g.peran],
        ["Email", g.email || "—"],
        ["Kata sandi", g.sandi ?? "Perlu reset — hubungi admin untuk kata sandi baru"],
        ["Alamat aplikasi", alamat],
      ])],
    };
  }

  function teksSlipGuru(g: AkunGuru): string {
    const alamat = typeof window !== "undefined" ? window.location.origin : "";
    const peran = (LABEL_PERAN as Record<string, string>)[g.peran] ?? g.peran;
    return [
      "Bismillah. Berikut akun Aplikasi Monitoring Santri Anda:",
      "",
      `Nama: ${g.nama}`,
      `Peran: ${peran}`,
      `Email: ${g.email || "-"}`,
      `Kata sandi: ${g.sandi ?? "perlu reset, hubungi admin untuk kata sandi baru"}`,
      `Alamat aplikasi: ${alamat}`,
      "",
      "Simpan pesan ini di tempat aman dan jangan diteruskan. Baarakallahu fiikum.",
    ].join("\n");
  }

  async function unduhSlipGuru(g: AkunGuru) {
    if (slipGuruId) return;
    setSlipGuruId(g.id); setPesanGuru(null);
    try {
      const d = dokumenSlipGuru(g);
      const blob = await (await import("@/lib/laporan-pdf")).pdfLaporan(d);
      simpanUnduhan(blob, namaFileLaporan(d.judul, "pdf"));
      setPesanGuru(g.sandi
        ? `Slip PDF ${g.nama} siap diunduh. Kirim hanya ke guru yang bersangkutan.`
        : `Slip PDF ${g.nama} dibuat dengan penanda perlu reset. Reset sandinya dulu agar slip berisi kata sandi.`);
    } catch (e: unknown) {
      setPesanGuru(e instanceof Error ? e.message : "Slip PDF gagal dibuat. Coba lagi.");
    } finally { setSlipGuruId(null); }
  }

  async function salinTeksGuru(g: AkunGuru) {
    setPesanGuru(null);
    try {
      await navigator.clipboard.writeText(teksSlipGuru(g));
      setPesanGuru(g.sandi
        ? `Teks akun ${g.nama} tersalin. Tempel ke WhatsApp guru yang bersangkutan.`
        : `Teks akun ${g.nama} tersalin dengan penanda perlu reset. Reset sandinya dulu agar teks berisi kata sandi.`);
    } catch {
      setPesanGuru("Gagal menyalin teks. Coba lagi, atau unduh Slip PDF-nya.");
    }
  }

  async function tanganiResetGuru(g: AkunGuru) {
    if (!window.confirm(`Reset kata sandi ${g.nama} (${g.email})? Kata sandi lamanya langsung tidak berlaku; sandi baru tercatat di arsip dan masuk lembar unduhan.`)) return;
    setResetGuruId(g.id); setPesanGuru(null);
    try {
      const token = await tokenAdmin();
      if (!token) { setPesanGuru("Sesi admin tidak ditemukan. Masuk kembali, lalu coba lagi."); return; }
      const respons = await fetch("/api/admin/akun-guru", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ profileId: g.id }),
      });
      const data: { error?: string; arsipTercatat?: boolean } = await respons.json().catch(() => ({}));
      if (!respons.ok) { setPesanGuru(data.error ?? "Reset kata sandi gagal. Coba lagi."); return; }
      setPesanGuru(data.arsipTercatat
        ? `Kata sandi ${g.nama} sudah direset dan tercatat. Unduh CSV/PDF terbaru untuk membagikannya.`
        : `Kata sandi ${g.nama} sudah direset tetapi gagal tercatat ke arsip. Reset ulang agar tercatat.`);
      await Promise.all([muatGuru(), muatArsip()]);
    } catch { setPesanGuru("Gagal menghubungi server. Periksa status akun sebelum mencoba lagi."); }
    finally { setResetGuruId(null); }
  }


  // Peran rangkap pengajar (tab Akun) — dimuat terpisah agar
  // kegagalannya (mis. migrasi peran_tambahan belum diterapkan)
  // tidak menggagalkan panel; pesannya tampil di bagiannya sendiri.
  const [daftarStafRangkap, setDaftarStafRangkap] = useState<
    AkunStafPeranRangkap[]
  >([]);
  const [drafRangkap, setDrafRangkap] = useState<
    Record<string, PeranTambahan[]>
  >({});
  const [galatRangkap, setGalatRangkap] = useState<string | null>(null);
  const [pesanRangkap, setPesanRangkap] = useState<string | null>(null);
  const [contohRangkap, setContohRangkap] = useState(false);
  const [simpanRangkapId, setSimpanRangkapId] = useState<string | null>(null);

  /**
   * Penautan pengajar-kelas (disetujui user 21 Des 2026,
   * transisi ketat): tiap pengajar ditautkan ke kelas per
   * perannya, mis. diniyyah Kelas 1 dan hifzh Kelas 3, agar
   * antar pengajar tidak saling melihat santri kelas lain.
   * Tersimpan ke tabel pengajar_kelas; RLS menegakkan pengajar
   * belum ditautkan tidak melihat santri apa pun.
   * Kunci draf: id akun -> peran -> daftar id kelas tercentang.
   */
  const [drafKelas, setDrafKelas] = useState<
    Record<string, Partial<Record<Peran, string[]>>>
  >({});
  const [pesanKelas, setPesanKelas] = useState<string | null>(null);
  const [simpanKelasId, setSimpanKelasId] = useState<string | null>(null);

  function alihDrafKelas(akunId: string, peran: Peran, kelasId: string) {
    setPesanKelas(null);
    setDrafKelas((lama) => {
      const perPeran = lama[akunId] ?? {};
      const sekarang = perPeran[peran] ?? [];
      const berikut = sekarang.includes(kelasId)
        ? sekarang.filter((k) => k !== kelasId)
        : [...sekarang, kelasId];
      return { ...lama, [akunId]: { ...perPeran, [peran]: berikut } };
    });
  }

  const muatRangkap = useCallback(async () => {
    try {
      const hasil = await ambilAkunStafPeranRangkap();
      setDaftarStafRangkap(hasil.data);
      setDrafRangkap(
        Object.fromEntries(
          hasil.data.map((a) => [a.id, [...a.peranTambahan]]),
        ),
      );
      setContohRangkap(hasil.sumberContoh);
      if (!hasil.sumberContoh) {
        try {
          const tautan = await ambilPenautanPengajarKelas();
          setDrafKelas(tautan.data);
        } catch (e: unknown) {
          setPesanKelas(
            e instanceof Error
              ? e.message
              : "Penautan pengajar-kelas belum dapat dimuat.",
          );
        }
      }
      if (hasil.sumberContoh) {
        // Contoh tampilan penautan: Ustzh. Fulanah diniyyah
        // Kelas 1 + hifzh Kelas 3; Ust. Fulan hifzh Kelas 3 +
        // ekstrakurikuler Kelas 3. Id kelas contoh dari
        // KELAS_CONTOH (tingkat 1/2/3).
        setDrafKelas({
          "contoh-staf-1": {
            [PERAN.PENGAJAR_HIFZH]: ["a0000000-0000-4000-8000-000000000003"],
            [PERAN.PENGAJAR_EKSTRAKURIKULER]: [
              "a0000000-0000-4000-8000-000000000003",
            ],
          },
          "contoh-staf-2": {
            [PERAN.PENGAJAR_DINIYYAH]: ["a0000000-0000-4000-8000-000000000001"],
            [PERAN.PENGAJAR_HIFZH]: ["a0000000-0000-4000-8000-000000000003"],
          },
        });
      }
      setGalatRangkap(null);
    } catch (e: unknown) {
      setGalatRangkap(
        e instanceof Error
          ? e.message
          : "Daftar peran rangkap belum dapat dimuat.",
      );
    }
  }, []);

  function alihDrafRangkap(akunId: string, peran: PeranTambahan) {
    setPesanRangkap(null);
    setDrafRangkap((lama) => {
      const sekarang = lama[akunId] ?? [];
      const berikut = sekarang.includes(peran)
        ? sekarang.filter((p) => p !== peran)
        : [...sekarang, peran];
      return { ...lama, [akunId]: berikut };
    });
  }

  async function tanganiSimpanRangkap(akun: AkunStafPeranRangkap) {
    if (contohRangkap || simpanRangkapId) return;
    setSimpanRangkapId(akun.id);
    setPesanRangkap(null);
    try {
      const hasil = await simpanPeranTambahan(
        akun,
        drafRangkap[akun.id] ?? [],
      );
      setDaftarStafRangkap((lama) =>
        lama.map((a) =>
          a.id === akun.id ? { ...a, peranTambahan: hasil.data } : a,
        ),
      );
      setDrafRangkap((lama) => ({ ...lama, [akun.id]: [...hasil.data] }));
      setPesanRangkap(
        hasil.data.length > 0
          ? `Peran rangkap ${akun.nama} tersimpan: peran utama ${LABEL_PERAN[akun.peranUtama]}, tambahan ${hasil.data.map((p) => LABEL_PERAN[p]).join(", ")}. Ia dapat memilih peran aktif di kerangka aplikasi.`
          : `Peran rangkap ${akun.nama} tersimpan: hanya peran utama ${LABEL_PERAN[akun.peranUtama]}, tanpa peran tambahan.`,
      );
    } catch (e: unknown) {
      setPesanRangkap(
        e instanceof Error ? e.message : "Gagal menyimpan peran rangkap.",
      );
    } finally {
      setSimpanRangkapId(null);
    }
  }

  async function tanganiSimpanKelas(akun: AkunStafPeranRangkap) {
    if (contohRangkap || simpanKelasId) return;
    setSimpanKelasId(akun.id);
    setPesanKelas(null);
    try {
      const hasil = await simpanPenautanPengajarKelas(
        akun,
        drafKelas[akun.id] ?? {},
      );
      setDrafKelas((lama) => ({ ...lama, [akun.id]: hasil.data }));
      const jumlah = Object.values(hasil.data).reduce(
        (n, kelas) => n + (kelas?.length ?? 0),
        0,
      );
      setPesanKelas(
        jumlah > 0
          ? `Penautan ${akun.nama} tersimpan (${jumlah} tautan kelas). Ia kini hanya melihat santri kelas tautannya per modul.`
          : `Penautan ${akun.nama} tersimpan tanpa kelas: ia tidak melihat santri apa pun sampai ditautkan.`,
      );
    } catch (e: unknown) {
      setPesanKelas(
        e instanceof Error ? e.message : "Gagal menyimpan penautan kelas.",
      );
    } finally {
      setSimpanKelasId(null);
    }
  }

  const muatSemua = useCallback(async () => {
    const [kelasHasil, santriHasil, semesterHasil, waliHasil, tautanHasil] =
      await Promise.all([
        ambilKelasAdmin(),
        ambilSemuaSantriAdmin(),
        ambilSemesterAdmin(),
        ambilAkunWali(),
        ambilTautanWali(),
      ]);
    setDaftarKelas(kelasHasil.data);
    setSemuaSantri(santriHasil.data);
    setDaftarSemester(semesterHasil.data);
    setDaftarWali(waliHasil.data);
    setDaftarTautan(tautanHasil.data);
    setSumberContoh(
      kelasHasil.sumberContoh ||
        santriHasil.sumberContoh ||
        semesterHasil.sumberContoh ||
        waliHasil.sumberContoh ||
        tautanHasil.sumberContoh,
    );
    setKelasBaruId((lama) => lama || kelasHasil.data[0]?.id || "");
    // Wali & santri pada form tautan TIDAK dipilih otomatis (audit
    // Fase 1): keduanya mulai dari penampung "Pilih wali…" /
    // "Pilih santri…" agar tautan tidak dibuat ke pasangan yang salah.
  }, []);

  /* Muat profil + semua data panel; juga target tombol coba lagi. */
  const muatAwal = useCallback(async () => {
    setGalatMuat(null);
    setMemuat(true);
    try {
      const [profilHasil] = await Promise.all([
        ambilProfilSaya(),
        muatSemua(),
      ]);
      setProfil(profilHasil.data);
    } catch (e: unknown) {
      setGalatMuat(
        e instanceof Error ? e.message : "Gagal memuat data panel admin.",
      );
    } finally {
      setMemuat(false);
    }
  }, [muatSemua]);

  useEffect(() => {
    void muatAwal();
  }, [muatAwal]);
  useEffect(() => {
    if (tab === "akun") { void muatArsip(); void muatGuru(); void muatRangkap(); }
    if (tab === "wali" || (tab === "akun" && bagianAkun === "orangtua"))
      void muatWhatsapp();
  }, [tab, bagianAkun, muatArsip, muatGuru, muatRangkap, muatWhatsapp]);

  /* Kelompok santri per kelas, mengikuti urutan tingkat kelas. */
  const santriTersaring = useMemo(() => {
    const kata = cariSantri.trim().toLocaleLowerCase("id-ID");
    return semuaSantri.filter(s => (
      (filterStatus === "semua" || (filterStatus === "aktif") === s.statusAktif) &&
      (filterKelas === "semua" || filterKelas === s.kelasId ||
        (filterKelas === "tanpa-kelas" && !daftarKelas.some(k => k.id === s.kelasId))) &&
      (!kata || `${s.nama} ${s.namaAyahWali} ${s.nis ?? ""}`.toLocaleLowerCase("id-ID").includes(kata))
    ));
  }, [semuaSantri, daftarKelas, cariSantri, filterKelas, filterStatus]);
  const kelompokSantri = useMemo(() => {
    const kelompok = daftarKelas.map((kelas) => ({
      kelas,
      santri: santriTersaring.filter((s) => s.kelasId === kelas.id),
    }));
    const tanpaKelas = santriTersaring.filter(
      (s) => !daftarKelas.some((k) => k.id === s.kelasId),
    );
    if (tanpaKelas.length > 0) {
      kelompok.push({
        kelas: { id: "tanpa-kelas", tingkat: 0, nama: "Tanpa Kelas" },
        santri: tanpaKelas,
      });
    }
    return kelompok.filter(k => k.santri.length > 0);
  }, [daftarKelas, santriTersaring]);

  const santriDariId = useCallback(
    (id: string) => semuaSantri.find((s) => s.id === id) ?? null,
    [semuaSantri],
  );

  /** Pasangan terpilih pada form tautan, ditampilkan dekat tombol. */
  const waliTerpilih = daftarWali.find((w) => w.id === waliPilih) ?? null;
  const santriUntukTautan = santriPilih ? santriDariId(santriPilih) : null;

  const jumlahAktif = semuaSantri.filter((s) => s.statusAktif).length;
  const waliTersaring = daftarWali.filter(w => w.nama.toLocaleLowerCase("id-ID").includes(cariWali.trim().toLocaleLowerCase("id-ID")));
  const arsipTersaring = daftarArsip.filter(a => `${a.nama} ${a.email}`.toLocaleLowerCase("id-ID").includes(cariArsip.trim().toLocaleLowerCase("id-ID")));


  /* ---------------- Santri: tambah / ubah / status ---------------- */

  async function tanganiTambahSantri() {
    if (sedangSimpanSantri) return;
    setPesanSantri(null);
    setSedangSimpanSantri(true);
    try {
      const hasil = await tambahSantriAdmin({
        nama: namaBaru,
        namaAyahWali: ayahBaru,
        kelasId: kelasBaruId,
      });
      setPesanSantri(
        `Santri tersimpan: ${hasil.data.nama} (${hasil.data.kelasNama}).` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara, hilang saat halaman dimuat ulang penuh.)"
            : ""),
      );
      setNamaBaru("");
      setAyahBaru("");
      await muatSemua();
    } catch (e: unknown) {
      setPesanSantri(
        e instanceof Error ? e.message : "Gagal menambah santri.",
      );
    } finally {
      setSedangSimpanSantri(false);
    }
  }

  function mulaiUbah(santri: Santri) {
    setEditId(santri.id);
    setNamaEdit(santri.nama);
    setAyahEdit(santri.namaAyahWali);
    setKelasEditId(santri.kelasId);
    setPesanSantri(null);
  }

  async function tanganiSimpanUbah() {
    if (!editId || sedangSimpanSantri) return;
    setPesanSantri(null);
    setSedangSimpanSantri(true);
    try {
      const hasil = await ubahSantriAdmin(editId, {
        nama: namaEdit,
        namaAyahWali: ayahEdit,
        kelasId: kelasEditId,
      });
      setPesanSantri(`Perubahan tersimpan: ${hasil.data.nama}.`);
      setEditId(null);
      await muatSemua();
    } catch (e: unknown) {
      setPesanSantri(
        e instanceof Error ? e.message : "Gagal mengubah santri.",
      );
    } finally {
      setSedangSimpanSantri(false);
    }
  }

  async function tanganiAturStatus(santri: Santri) {
    if (sedangSimpanSantri) return;
    // Menonaktifkan menghilangkan santri dari daftar modul lain —
    // minta konfirmasi yang menyebut nama dan akibatnya (audit
    // Fase 3). Mengaktifkan kembali tidak memerlukan konfirmasi.
    if (
      santri.statusAktif &&
      !window.confirm(
        `${santri.nama} akan dinonaktifkan dan hilang dari daftar modul lain. Datanya tetap tersimpan dan dapat diaktifkan kembali kapan saja. Lanjutkan?`,
      )
    ) {
      return;
    }
    setPesanSantri(null);
    setSedangSimpanSantri(true);
    try {
      const hasil = await aturStatusAktifSantriAdmin(
        santri.id,
        !santri.statusAktif,
      );
      setPesanSantri(
        hasil.data.statusAktif
          ? `${hasil.data.nama} diaktifkan kembali.`
          : `${hasil.data.nama} dinonaktifkan — tidak tampil lagi di daftar santri modul lain, datanya tetap tersimpan.`,
      );
      if (editId === santri.id) setEditId(null);
      await muatSemua();
    } catch (e: unknown) {
      setPesanSantri(
        e instanceof Error ? e.message : "Gagal mengubah status santri.",
      );
    } finally {
      setSedangSimpanSantri(false);
    }
  }

  /* ---------------- Semester: buat ---------------- */

  async function tanganiTambahSemester() {
    setPesanSemester(null);
    setSedangSimpanSemester(true);
    try {
      const hasil = await tambahSemesterAdmin({
        nama: namaSemester,
        jenis: jenisSemester,
        tahunAjaran,
        tanggalMulai,
        tanggalSelesai,
      });
      setPesanSemester(
        `Semester tersimpan: ${hasil.data.nama} (${LABEL_SEMESTER[hasil.data.jenis]}, ${hasil.data.tahunAjaran}).` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara, hilang saat halaman dimuat ulang penuh.)"
            : ""),
      );
      setNamaSemester("");
      setTahunAjaran("");
      setTanggalMulai("");
      setTanggalSelesai("");
      await muatSemua();
    } catch (e: unknown) {
      setPesanSemester(
        e instanceof Error ? e.message : "Gagal membuat semester.",
      );
    } finally {
      setSedangSimpanSemester(false);
    }
  }

  /* ---------------- Semester: ubah / hapus ---------------- */

  function mulaiUbahSemester(sem: SemesterLengkap) {
    setEditSemesterId(sem.id);
    setNamaSemesterEdit(sem.nama);
    setJenisSemesterEdit(sem.jenis);
    setTahunAjaranEdit(sem.tahunAjaran);
    setTanggalMulaiEdit(sem.tanggalMulai);
    setTanggalSelesaiEdit(sem.tanggalSelesai);
    setPesanSemester(null);
  }

  async function tanganiSimpanUbahSemester() {
    if (!editSemesterId) return;
    setPesanSemester(null);
    setSedangSimpanSemester(true);
    try {
      const hasil = await ubahSemesterAdmin(editSemesterId, {
        nama: namaSemesterEdit,
        jenis: jenisSemesterEdit,
        tahunAjaran: tahunAjaranEdit,
        tanggalMulai: tanggalMulaiEdit,
        tanggalSelesai: tanggalSelesaiEdit,
      });
      setPesanSemester(
        `Perubahan semester tersimpan: ${hasil.data.nama} (${LABEL_SEMESTER[hasil.data.jenis]}, ${hasil.data.tahunAjaran}).`,
      );
      setEditSemesterId(null);
      await muatSemua();
    } catch (e: unknown) {
      setPesanSemester(
        e instanceof Error ? e.message : "Gagal mengubah semester.",
      );
    } finally {
      setSedangSimpanSemester(false);
    }
  }

  async function tanganiHapusSemester(sem: SemesterLengkap) {
    // Konfirmasi menyebut nama semester dan batas amannya: semester
    // yang sudah dipakai nilai ujian ditolak database (dijelaskan
    // lapisan data) agar riwayat nilai tidak yatim.
    if (
      !window.confirm(
        `Hapus semester "${sem.nama}" (${LABEL_SEMESTER[sem.jenis]}, ${sem.tahunAjaran})? Semester yang sudah dipakai nilai ujian tidak dapat dihapus dan akan ditolak sistem.`,
      )
    ) {
      return;
    }
    setPesanSemester(null);
    try {
      await hapusSemesterAdmin(sem.id);
      setPesanSemester(`Semester dihapus: ${sem.nama}.`);
      if (editSemesterId === sem.id) setEditSemesterId(null);
      await muatSemua();
    } catch (e: unknown) {
      setPesanSemester(
        e instanceof Error ? e.message : "Gagal menghapus semester.",
      );
    }
  }

  /* ---------------- Tautan wali: tambah / lepas ---------------- */

  async function tanganiTambahTautan() {
    setPesanTautan(null);
    setSedangSimpanTautan(true);
    try {
      const hasil = await tambahTautanWali(waliPilih, santriPilih);
      const wali = daftarWali.find((w) => w.id === hasil.data.profileId);
      const santri = santriDariId(hasil.data.santriId);
      setPesanTautan(
        `Tertaut: ${wali?.nama ?? "wali"} sekarang dapat melihat data ${santri?.nama ?? "santri tersebut"}.` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara, hilang saat halaman dimuat ulang penuh.)"
            : ""),
      );
      await muatSemua();
    } catch (e: unknown) {
      setPesanTautan(
        e instanceof Error ? e.message : "Gagal menautkan wali.",
      );
    } finally {
      setSedangSimpanTautan(false);
    }
  }

  async function tanganiLepasTautan(profileId: string, santriId: string) {
    const wali = daftarWali.find((w) => w.id === profileId);
    const santri = santriDariId(santriId);
    // Konfirmasi menyebut pasangan wali–santri dan akibatnya (audit
    // Fase 3), menggantikan tombol ✕ kecil yang mudah tersentuh.
    if (
      !window.confirm(
        `Lepas tautan ${wali?.nama ?? "wali ini"} dari ${santri?.nama ?? "santri ini"}? ${wali?.nama ?? "Wali tersebut"} tidak lagi dapat melihat data ${santri?.nama ?? "santri tersebut"}.`,
      )
    ) {
      return;
    }
    setPesanTautan(null);
    try {
      await hapusTautanWali(profileId, santriId);
      setPesanTautan(
        `Tautan dilepas: ${wali?.nama ?? "wali"} tidak lagi dapat melihat data ${santri?.nama ?? "santri tersebut"}.`,
      );
      await muatSemua();
    } catch (e: unknown) {
      setPesanTautan(
        e instanceof Error ? e.message : "Gagal melepas tautan wali.",
      );
    }
  }

  /* ---------------- Buat akun pengguna (tab Akun) ---------------- */

  async function tanganiBuatAkun() {
    setPesanAkun(null);
    setHasilAkun(null);
    setAkunBelumAktif(false);
    if (!supabaseTerhubung()) {
      setPesanAkun(
        "Fitur pembuatan akun memerlukan login asli (mode Supabase) dan kunci layanan yang dipasang di server.",
      );
      return;
    }
    setSedangBuatAkun(true);
    try {
      const supabase = buatKlienBrowser();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setPesanAkun(
          "Sesi admin tidak ditemukan. Masuk kembali, lalu coba lagi.",
        );
        return;
      }
      const respons = await fetch("/api/admin/buat-akun", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          nama: namaAkun,
          email: emailAkun,
          peran: peranAkun,
        }),
      });
      const data: {
        error?: unknown;
        email?: unknown;
        kataSandiSementara?: unknown;
        arsipTercatat?: unknown;
      } = await respons.json().catch(() => ({}));
      if (respons.status === 501) {
        // Kunci layanan belum dipasang di server (langkah manual pemilik).
        setAkunBelumAktif(true);
        return;
      }
      if (!respons.ok) {
        setPesanAkun(
          typeof data.error === "string"
            ? data.error
            : "Gagal membuat akun. Coba lagi.",
        );
        return;
      }
      setHasilAkun({
        email: String(data.email ?? emailAkun),
        kataSandiSementara: String(data.kataSandiSementara ?? ""),
        arsipTercatat: data.arsipTercatat === true,
      });
      setNamaAkun("");
      setEmailAkun("");
      // Segarkan daftar arsip agar kredensial yang baru dicatat
      // langsung tampil di bagian Arsip Kredensial.
      await Promise.all([muatArsip(), muatGuru()]);
    } catch {
      setPesanAkun("Gagal menghubungi server. Coba lagi beberapa saat lagi.");
    } finally {
      setSedangBuatAkun(false);
    }
  }

  /* ---------------- Arsip kredensial: hapus entri ---------------- */

  async function tanganiHapusArsip(arsip: ArsipKredensial) {
    // Konfirmasi menyebut nama + akibatnya: hanya entri arsip yang
    // hilang; akun pemiliknya tetap ada dan tetap dapat masuk.
    if (
      !window.confirm(
        `Hapus arsip kredensial ${arsip.nama} (${arsip.email})? Hanya catatan arsipnya yang hilang — akunnya tetap ada dan pemiliknya tetap dapat masuk seperti biasa.`,
      )
    ) {
      return;
    }
    setPesanArsip(null);
    try {
      await hapusArsipKredensial(arsip.id);
      setPesanArsip(
        `Arsip kredensial dihapus: ${arsip.nama} (${arsip.email}).`,
      );
      await muatArsip();
    } catch (e: unknown) {
      setPesanArsip(
        e instanceof Error ? e.message : "Gagal menghapus arsip kredensial.",
      );
    }
  }

  /**
   * Isi penautan orang tua: formulir tambah tautan + daftar
   * orang tua/wali (lepas tautan, nomor WhatsApp). Dulu di tab
   * Wali; kini penautan utama di Akun > Penautan Orang Tua,
   * tab Wali khusus saklar/antrean/rekap laporan WhatsApp.
   */
  const isiPenautanOrangTua = (
    <>
        <details className={ui.editor} id="tambah-tautan"><summary><span><Ikon nama="akun" ukuran={18} /> Tambah tautan</span><Ikon nama="chevron-kanan" ukuran={17} /></summary>
        <div className="formulir" style={{ maxWidth: "100%" }}>
          <label>
            Akun wali
            <PilihCari ariaLabel="Akun wali" nilai={waliPilih} onUbah={setWaliPilih} placeholder="Ketik nama wali…" opsi={[{nilai:"",label:"Pilih wali…"},...daftarWali.map(w=>({nilai:w.id,label:w.labelPeran?`${w.nama} — ${w.labelPeran}`:w.nama,cari:`${w.nama} ${w.labelPeran??""}`}))]} />
          </label>
          <label>
            Santri (anaknya)
            <PilihCari ariaLabel="Santri anaknya" nilai={santriPilih} onUbah={setSantriPilih} placeholder="Ketik nama atau NIS…" opsi={[{nilai:"",label:"Pilih santri…"},...semuaSantri.map(s=>({nilai:s.id,label:`${s.nama} · ${s.kelasNama}${s.statusAktif?"":" (nonaktif)"}`,cari:`${s.nis??""} ${s.namaAyahWali}`}))]} />
          </label>
          <p className="catatan-kaki" style={{ margin: 0 }}>
            {waliTerpilih && santriUntukTautan ? (
              <>
                Pasangan yang akan ditautkan:{" "}
                <strong>{waliTerpilih.nama}</strong> →{" "}
                <strong>
                  {santriUntukTautan.nama} · {santriUntukTautan.kelasNama}
                </strong>
              </>
            ) : (
              "Pilih wali dan santri terlebih dahulu — tombol Tautkan aktif setelah keduanya dipilih."
            )}
          </p>
          <button
            type="button"
            className="tombol"
            onClick={tanganiTambahTautan}
            disabled={
              sedangSimpanTautan ||
              daftarWali.length === 0 ||
              !waliPilih ||
              !santriPilih
            }
          >
            {sedangSimpanTautan && <Putaran />} {sedangSimpanTautan ? "Menyimpan…" : "Tautkan"}
          </button>
        </div>
        </details>
        {pesanTautan && (
          <p className={ui.feedback} role="status" style={{ marginTop: 10 }}>
            {pesanTautan}
          </p>
        )}

        <div className={ui.listHeading}><h3>Daftar orang tua/wali</h3><span>{waliTersaring.length} dari {daftarWali.length}</span></div>
        <label>Cari akun orang tua<input type="search" value={cariWali} onChange={e=>setCariWali(e.target.value)} placeholder="Nama orang tua/wali" /></label>
        {cariWali && <button type="button" className="tombol tombol-sekunder" onClick={()=>setCariWali("")}>Reset pencarian</button>}
        {daftarWali.length === 0 ? (
          <p>
            Belum ada akun orang tua/wali yang terdaftar. Orang tua
            mendaftar sendiri di halaman Daftar; setelah akunnya
            ada, tautkan akunnya ke anaknya di sini.
          </p>
        ) : (
          <div className={ui.list}>
            {waliTersaring.length === 0 && <p className={ui.empty}>Tidak ada orang tua/wali yang cocok.</p>}
            {waliTersaring.map((wali) => {
              const tautanWali = daftarTautan.filter(
                (t) => t.profileId === wali.id,
              );
              return (
                <div
                  key={wali.id}
                  className={ui.listCard}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 10 }}
                  >
                    <AvatarInisial nama={wali.nama} ukuran="kecil" />
                    <div className="admin-nama-v2">{wali.nama}<small className={ui.caption}>{wali.labelPeran ? `${wali.labelPeran} · ` : ""}{tautanWali.length} santri tertaut</small></div>
                  </div>
                  {tautanWali.length === 0 ? (
                    <p className="catatan-kaki" style={{ marginTop: 6 }}>
                      Belum tertaut ke santri mana pun — wali ini belum
                      dapat melihat data santri apa pun.
                    </p>
                  ) : (
                    <div
                      style={{ display: "grid", gap: 8, marginTop: 8 }}
                      aria-label={`Santri tertaut untuk ${wali.nama}`}
                    >
                      {tautanWali.map((t) => {
                        const santri = santriDariId(t.santriId);
                        return (
                          <div
                            key={t.santriId}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              flexWrap: "wrap",
                            }}
                          >
                            <span
                              style={{ flex: "1 1 160px", fontWeight: 600 }}
                            >
                              {santri
                                ? `${santri.nama} · ${santri.kelasNama}`
                                : t.santriId}
                            </span>
                            <button
                              type="button"
                              className="tombol tombol-kecil tombol-sekunder"
                              aria-label={`Lepas tautan ${wali.nama} dari ${santri?.nama ?? "santri ini"}`}
                              onClick={() =>
                                tanganiLepasTautan(wali.id, t.santriId)
                              }
                            >
                              Lepas
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end", marginTop: 10 }}>
                    <label style={{ flex: "1 1 200px" }}>
                      Nomor WhatsApp wali
                      <input
                        type="tel"
                        inputMode="tel"
                        className="masukan"
                        placeholder="Mis. 0812 3456 7890"
                        value={nomorEdit[wali.id] ?? ""}
                        onChange={(e) =>
                          setNomorEdit((lama) => ({ ...lama, [wali.id]: e.target.value }))
                        }
                        aria-label={`Nomor WhatsApp ${wali.nama}`}
                      />
                    </label>
                    <button
                      type="button"
                      className="tombol tombol-kecil"
                      disabled={
                        sedangSimpanWhatsapp ||
                        (nomorEdit[wali.id] ?? "") === (nomorWali[wali.id] ?? "")
                      }
                      onClick={() => void tanganiSimpanNomor(wali.id, wali.nama)}
                    >
                      Simpan nomor
                    </button>
                  </div>
                  <small className={ui.caption}>
                    {nomorWali[wali.id]
                      ? `Tersimpan: ${samarkanNomor(nomorWali[wali.id])}. Kosongkan lalu simpan untuk menghapus.`
                      : "Belum ada nomor — wali ini tidak menerima laporan WhatsApp."}
                  </small>

                </div>
              );
            })}
          </div>
        )}

    </>
  );

  return (
    <div className={`${ui.root} ${ui.admin}`}>
      {sumberContoh && (
        <PenandaTahap teks="DATA CONTOH · FIKSI — env Supabase belum terisi" />
      )}
      <header className="master-modul-hero"><div><h1 className="judul-halaman">Panel Admin</h1>
      <p className="subjudul">
        Kelola santri, semester, tautan akun wali ke anaknya, dan
        pembuatan akun pengguna.
      </p></div></header>

      {galatMuat && (
        <KartuGalat pesan={galatMuat} onCobaLagi={() => void muatAwal()} />
      )}

      <div role="tablist" aria-label="Bagian panel admin" className="admin-tab-v2">
        {DAFTAR_TAB_ADMIN.map((t) => {
          const aktif = tab === t.kunci;
          return (
            <Link
              key={t.kunci}
              role="tab"
              id={`tab-admin-${t.kunci}`}
              aria-selected={aktif}
              aria-current={aktif ? "page" : undefined}
              aria-controls={`panel-admin-${t.kunci}`}
              href={t.href}
            >
              <Ikon nama={t.ikon} ukuran={19} /> <span>{t.label}</span>
            </Link>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`panel-admin-${tab}`}
        aria-labelledby={`tab-admin-${tab}`}
      >
      {memuat ? <RangkaKartu /> : galatMuat ? null : <>
      {/* ------------ 1) Kelola santri ------------ */}
      {tab === "santri" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Kelola santri</h2>
        <div className={ui.stats} aria-label="Ringkasan santri">
          <div><small>Terdaftar</small><strong>{semuaSantri.length}</strong></div>
          <div><small>Aktif</small><strong>{jumlahAktif}</strong></div>
          <div><small>Nonaktif</small><strong>{semuaSantri.length - jumlahAktif}</strong></div>
        </div>
        <p className={ui.caption}>Data santri nonaktif tetap tersimpan, tetapi tidak tampil di daftar modul lain.</p>
        <details className={ui.editor} id="tambah-santri">
          <summary><span><Ikon nama="santri" ukuran={18} /> Tambah santri</span><Ikon nama="chevron-kanan" ukuran={17} /></summary>
        <div className="formulir" style={{ maxWidth: "100%" }}>
          <label>
            Nama santri
            <input
              type="text"
              className="masukan"
              value={namaBaru}
              onChange={(e) => setNamaBaru(e.target.value)}
              placeholder="Nama lengkap santri"
            />
          </label>
          <label>
            Nama ayah / wali
            <input
              type="text"
              className="masukan"
              value={ayahBaru}
              onChange={(e) => setAyahBaru(e.target.value)}
              placeholder="Nama ayah atau wali santri"
            />
          </label>
          <label>
            Kelas
            <PilihCari ariaLabel="Kelas santri baru" nilai={kelasBaruId} onUbah={setKelasBaruId} placeholder="Ketik nama kelas…" opsi={daftarKelas.map(k=>({nilai:k.id,label:`${k.nama} (Tingkat ${k.tingkat})`}))} />
          </label>
          <button
            type="button"
            className="tombol"
            onClick={tanganiTambahSantri}
            disabled={sedangSimpanSantri || !namaBaru.trim() || !ayahBaru.trim() || !kelasBaruId}
          >
            {sedangSimpanSantri && <Putaran />} {sedangSimpanSantri ? "Menyimpan…" : "Tambah santri"}
          </button>
        </div>
        </details>
        {pesanSantri && !editId && <p className={ui.feedback} role="status">{pesanSantri}</p>}
        <TombolLaporan saring laporan={{judul:"Data induk santri",cakupan:"Sesuai pencarian, kelas dan status",contoh:sumberContoh,bagian:[daftarSantriLaporan(santriTersaring)]}} nonaktif={memuat||!!galatMuat||!santriTersaring.length}/>
        <div className={ui.listHeading}><h3>Daftar santri</h3><span role="status">{santriTersaring.length} dari {semuaSantri.length}</span></div>
        <div className={ui.filters}>
          <label className={ui.search}>Cari santri<input type="search" value={cariSantri} onChange={e => setCariSantri(e.target.value)} placeholder="Nama, wali, atau NIS" /></label>
          <label>Kelas<PilihCari ariaLabel="Filter kelas" nilai={filterKelas} onUbah={setFilterKelas} placeholder="Ketik nama kelas…" opsi={[{nilai:"semua",label:"Semua kelas"},...daftarKelas.map(k=>({nilai:k.id,label:k.nama})),...(semuaSantri.some(s=>!daftarKelas.some(k=>k.id===s.kelasId))?[{nilai:"tanpa-kelas",label:"Tanpa kelas"}]:[])]} /></label>
          <label>Status<select aria-label="Filter status" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
            <option value="semua">Semua status</option><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>
          </select></label>
          {(cariSantri || filterKelas !== "semua" || filterStatus !== "semua") && <button type="button" className="tombol tombol-sekunder" onClick={() => {setCariSantri("");setFilterKelas("semua");setFilterStatus("semua");}}>Reset filter</button>}
        </div>
        {santriTersaring.length === 0 && <p className={ui.empty}>Tidak ada santri pada pilihan ini.</p>}
        {kelompokSantri.map(({ kelas, santri: isiKelas }) => (
          <div key={kelas.id} style={{ marginTop: 12 }}>
            <h3 style={{ margin: "0 0 8px" }}>
              {kelas.nama} · {isiKelas.length} santri
            </h3>
            {isiKelas.length === 0 ? (
              <p className="catatan-kaki">Belum ada santri di kelas ini.</p>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {isiKelas.map((s) => (
                  <div
                    key={s.id}
                    className={ui.listCard}
                  >
                    <div className={ui.personRow}>
                      <AvatarInisial nama={s.nama} ukuran="kecil" />
                      <div style={{ flex: "1 1 140px", minWidth: 0 }}>
                        <div className="admin-nama-v2">
                          {s.nama}
                          <span className={`lencana ${s.statusAktif ? "lencana--hadir" : "lencana--netral"}`}>{s.statusAktif ? "Aktif" : "Nonaktif"}</span>
                        </div>
                        <div
                          style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}
                        >
                          Ayah/Wali: {s.namaAyahWali}
                          {s.nis ? ` · NIS ${s.nis}` : ""}
                        </div>
                      </div>
                      <div className={ui.actions}>
                        <button
                          type="button"
                          className="tombol tombol-kecil tombol-sekunder"
                          disabled={sedangSimpanSantri}
                          aria-expanded={editId === s.id}
                          onClick={() =>
                            editId === s.id ? setEditId(null) : mulaiUbah(s)
                          }
                        >
                          {editId === s.id ? "Tutup" : "Ubah"}
                        </button>
                        <button
                          type="button"
                          className="tombol tombol-kecil tombol-sekunder"
                          disabled={sedangSimpanSantri}
                          onClick={() => tanganiAturStatus(s)}
                        >
                          {s.statusAktif ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </div>
                    </div>

                    {editId === s.id && (
                      <div
                        className="formulir"
                        style={{ maxWidth: "100%", marginTop: 10 }}
                      >
                        <label>
                          Nama santri
                          <input
                            type="text"
                            className="masukan"
                            value={namaEdit}
                            onChange={(e) => setNamaEdit(e.target.value)}
                          />
                        </label>
                        <label>
                          Nama ayah / wali
                          <input
                            type="text"
                            className="masukan"
                            value={ayahEdit}
                            onChange={(e) => setAyahEdit(e.target.value)}
                          />
                        </label>
                        <label>
                          Kelas
                          <PilihCari ariaLabel="Kelas santri" nilai={kelasEditId} onUbah={setKelasEditId} placeholder="Ketik nama kelas…" opsi={daftarKelas.map(k=>({nilai:k.id,label:`${k.nama} (Tingkat ${k.tingkat})`}))} />
                        </label>
                        {pesanSantri && <p className={ui.feedback} role="status">{pesanSantri}</p>}
                        <div className={ui.actions}>
                          <button
                            type="button"
                            className="tombol"
                            onClick={tanganiSimpanUbah}
                            disabled={sedangSimpanSantri}
                          >
                            {sedangSimpanSantri && <Putaran />} {sedangSimpanSantri
                              ? "Menyimpan…"
                              : "Simpan perubahan"}
                          </button>
                          <button
                            type="button"
                            className="tombol tombol-sekunder"
                            onClick={() => setEditId(null)}
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

      </section>

      )}

      {/* ------------ 2) Kelola semester ------------ */}
      {tab === "semester" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Kelola semester</h2>
        <p>
          Semester dipakai formulir nilai ujian (hifzh &amp; diniyyah) dan
          rekap semesteran. Semester yang sudah dipakai nilai ujian tidak
          dapat dihapus, agar riwayat nilai tetap utuh.
        </p>
        <details className={ui.editor} id="tambah-semester"><summary><span><Ikon nama="kalender" ukuran={18} /> Buat semester baru</span><Ikon nama="chevron-kanan" ukuran={17} /></summary>
        <div className="formulir" style={{ maxWidth: "100%" }}>
          <label>
            Nama semester
            <input
              type="text"
              className="masukan"
              value={namaSemester}
              onChange={(e) => setNamaSemester(e.target.value)}
              placeholder="Mis. Semester Gasal 1448/1449 H"
            />
          </label>
          <label>
            Jenis
            <select
              className="masukan"
              value={jenisSemester}
              onChange={(e) =>
                setJenisSemester(e.target.value as JenisSemester)
              }
            >
              <option value="gasal">{LABEL_SEMESTER.gasal}</option>
              <option value="genap">{LABEL_SEMESTER.genap}</option>
            </select>
          </label>
          <label>
            Tahun ajaran
            <input
              type="text"
              className="masukan"
              value={tahunAjaran}
              onChange={(e) => setTahunAjaran(e.target.value)}
              placeholder="Mis. 1448/1449 H"
            />
          </label>
          <label>
            Tanggal mulai
            <input
              type="date"
              value={tanggalMulai}
              onChange={(e) => setTanggalMulai(e.target.value)}
            />
          </label>
          <label>
            Tanggal selesai
            <input
              type="date"
              value={tanggalSelesai}
              onChange={(e) => setTanggalSelesai(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="tombol"
            onClick={tanganiTambahSemester}
            disabled={sedangSimpanSemester}
          >
            {sedangSimpanSemester && <Putaran />} {sedangSimpanSemester ? "Menyimpan…" : "Buat semester"}
          </button>
        </div>
        </details>
        {pesanSemester && !editSemesterId && <p className={ui.feedback} role="status">{pesanSemester}</p>}
        <p className="catatan-kaki">
          Satu tahun ajaran hanya boleh punya satu semester gasal dan
          satu semester genap.
        </p>

        <TombolLaporan laporan={{judul:"Daftar semester",cakupan:"Seluruh semester terdaftar",contoh:sumberContoh,bagian:[bagian("Semester",["Semester","Jenis","Tahun ajaran","Mulai","Selesai"],daftarSemester.map(s=>[s.nama,s.jenis,s.tahunAjaran,s.tanggalMulai,s.tanggalSelesai]))]}} nonaktif={memuat||!!galatMuat||!daftarSemester.length}/>
        <div className={ui.listHeading}><h3>Daftar semester</h3><span>{daftarSemester.length} semester</span></div>
        {daftarSemester.length === 0 ? (
          <p>
            Belum ada semester. Buat semester pertama lewat formulir di
            atas — selama belum ada, nilai ujian belum bisa diisi.
          </p>
        ) : (
          <div className="daftar-tumpuk">
            {daftarSemester.map((sem) => {
              const status = statusSemester(sem);
              return (
                <div key={sem.id} className={ui.listCard}>
                  <div className="baris-daftar semester-baris">
                    <LingkaranIkon nama="kalender" warna="biru" />
                    <span className="baris-teks">
                      <span className="baris-judul">{sem.nama}</span>
                      <span className="baris-ket">
                        {LABEL_SEMESTER[sem.jenis]} · Tahun ajaran{" "}
                        {sem.tahunAjaran}
                      </span>
                      <span className="baris-ket">
                        {formatTanggalSingkat(sem.tanggalMulai)} –{" "}
                        {formatTanggalSingkat(sem.tanggalSelesai)}
                      </span>
                    </span>
                    <div className="semester-footer">
                      <span
                        className={`lencana ${
                          status === "berjalan"
                            ? "lencana--hadir"
                            : "lencana--netral"
                        }`}
                      >
                        {LABEL_STATUS_SEMESTER[status]}
                      </span>
                      <span className="semester-aksi">
                        <button
                          type="button"
                          className="semester-tombol"
                          aria-label={`${editSemesterId === sem.id ? "Tutup formulir" : "Ubah"} semester ${sem.nama}`}
                          title={editSemesterId === sem.id ? "Tutup formulir" : "Ubah semester"}
                          aria-expanded={editSemesterId === sem.id}
                          aria-controls={editSemesterId === sem.id ? `form-semester-${sem.id}` : undefined}
                          onClick={() =>
                            editSemesterId === sem.id
                              ? setEditSemesterId(null)
                              : mulaiUbahSemester(sem)
                          }
                        >
                          <Ikon nama={editSemesterId === sem.id ? "tutup" : "pena"} ukuran={18} /> <span>{editSemesterId === sem.id ? "Tutup" : "Ubah"}</span>
                        </button>
                        <button
                          type="button"
                          className="semester-tombol semester-tombol--hapus"
                          aria-label={`Hapus semester ${sem.nama}`}
                          title="Hapus semester"
                          onClick={() => void tanganiHapusSemester(sem)}
                        >
                          <Ikon nama="hapus" ukuran={18} /> <span>Hapus</span>
                        </button>
                      </span>
                    </div>
                  </div>

                  {editSemesterId === sem.id && (
                    <div
                      id={`form-semester-${sem.id}`}
                      className="formulir"
                      style={{ maxWidth: "100%", marginTop: 10 }}
                    >
                      <label>
                        Nama semester
                        <input
                          type="text"
                          className="masukan"
                          value={namaSemesterEdit}
                          onChange={(e) => setNamaSemesterEdit(e.target.value)}
                        />
                      </label>
                      <label>
                        Jenis
                        <select
                          className="masukan"
                          value={jenisSemesterEdit}
                          onChange={(e) =>
                            setJenisSemesterEdit(
                              e.target.value as JenisSemester,
                            )
                          }
                        >
                          <option value="gasal">{LABEL_SEMESTER.gasal}</option>
                          <option value="genap">{LABEL_SEMESTER.genap}</option>
                        </select>
                      </label>
                      <label>
                        Tahun ajaran
                        <input
                          type="text"
                          className="masukan"
                          value={tahunAjaranEdit}
                          onChange={(e) => setTahunAjaranEdit(e.target.value)}
                        />
                      </label>
                      <label>
                        Tanggal mulai
                        <input
                          type="date"
                          value={tanggalMulaiEdit}
                          onChange={(e) => setTanggalMulaiEdit(e.target.value)}
                        />
                      </label>
                      <label>
                        Tanggal selesai
                        <input
                          type="date"
                          value={tanggalSelesaiEdit}
                          onChange={(e) =>
                            setTanggalSelesaiEdit(e.target.value)
                          }
                        />
                      </label>
                      {pesanSemester && <p className={ui.feedback} role="status">{pesanSemester}</p>}
                      <div className={ui.actions}>
                        <button
                          type="button"
                          className="tombol"
                          onClick={tanganiSimpanUbahSemester}
                          disabled={sedangSimpanSemester}
                        >
                          {sedangSimpanSemester && <Putaran />} {sedangSimpanSemester
                            ? "Menyimpan…"
                            : "Simpan perubahan"}
                        </button>
                        <button
                          type="button"
                          className="tombol tombol-sekunder"
                          onClick={() => setEditSemesterId(null)}
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <p className="catatan-kaki">
          Status semester mengikuti tanggal mulai dan selesai.
        </p>

      </section>

      )}

      {/* ------------ Kelola slot jadwal ------------ */}
      {tab === "jadwal" && <BagianJadwal />}

      {/* ------------ 3) Tautan wali ------------ */}
      {tab === "wali" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Laporan WhatsApp wali</h2>
        <p>
          Saklar, antrean, dan rekap laporan WhatsApp untuk wali.
          Penautan akun orang tua ke santri anaknya dan nomor
          WhatsApp tiap wali dikelola di tab Akun, menu Penautan
          Orang Tua.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/admin?tab=akun&bagian=orangtua" className="tombol tombol-sekunder">
            Penautan orang tua
          </Link>
        </div>

        <div className={ui.listHeading}><h3>Laporan WhatsApp ke wali</h3><span>{saklarWhatsapp ? "Menyala" : "Mati"}</span></div>
        <p className="catatan-kaki" style={{ marginTop: 0 }}>
          Bila menyala, setiap laporan yang disimpan — setoran hifzh,
          kehadiran, perizinan, penilaian pelajaran, ujian, tagihan dan
          pembayaran, catatan musyrif, kesehatan, kehadiran olahraga,
          informasi dan agenda pondok — akan diantrekan sebagai pesan
          WhatsApp untuk wali santri yang nomornya terisi di bawah, lalu
          dikirim bertahap oleh server pondok. Bila mati, tidak ada
          pesan yang dibuat.
        </p>
        {galatWhatsapp ? (
          <p className="pesan-galat" role="alert">{galatWhatsapp}</p>
        ) : (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className={saklarWhatsapp ? "tombol tombol-sekunder" : "tombol"}
              aria-pressed={saklarWhatsapp}
              disabled={sedangSimpanWhatsapp}
              onClick={() => void tanganiSaklarWhatsapp(!saklarWhatsapp)}
            >
              {sedangSimpanWhatsapp && <Putaran />}
              {saklarWhatsapp ? "Matikan laporan WhatsApp" : "Nyalakan laporan WhatsApp"}
            </button>
            <button
              type="button"
              className="tombol tombol-kecil tombol-sekunder"
              onClick={() => void muatWhatsapp()}
            >
              Muat ulang antrean
            </button>
          </div>
        )}
        {pesanWhatsapp && (
          <p className={ui.feedback} role="status" style={{ marginTop: 10 }}>
            {pesanWhatsapp}
          </p>
        )}
        {antreanWhatsapp.length > 0 && (
          <div className={ui.list} style={{ marginTop: 10 }} aria-label="Antrean WhatsApp terakhir">
            {antreanWhatsapp.map((a) => (
              <div key={a.id} className={ui.listCard}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <strong style={{ flex: "1 1 180px" }}>
                    {LABEL_JENIS_WHATSAPP[a.jenis]}
                    {a.santriNama ? ` · ${a.santriNama}` : ""}
                  </strong>
                  <span>{LABEL_STATUS_WHATSAPP[a.status]}</span>
                </div>
                <small className={ui.caption}>
                  Ke {samarkanNomor(a.nomorTujuan)} · dibuat {formatTanggalWaktu(a.dibuatPada)}
                  {a.terkirimPada ? ` · terkirim ${formatTanggalWaktu(a.terkirimPada)}` : ""}
                  {a.percobaan > 0 ? ` · percobaan ${a.percobaan}` : ""}
                </small>
                {a.errorTerakhir && (
                  <p className="catatan-kaki" style={{ marginTop: 4 }}>{a.errorTerakhir}</p>
                )}
              </div>
            ))}
          </div>
        )}

        <div className={ui.listHeading}><h3>Rekap keseluruhan ke wali</h3></div>
        <p className="catatan-kaki" style={{ marginTop: 0 }}>
          Kirim ringkasan setoran, kehadiran, penilaian, perizinan,
          kesehatan, catatan musyrif, dan tagihan untuk satu pekan,
          satu bulan, atau rentang tanggal bebas — per santri atau
          semua wali yang punya nomor. Saklar laporan harus menyala.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ flex: "1 1 160px" }}>
            Rentang
            <select
              className="masukan"
              value={rentangRekap}
              onChange={(e) => {
                setRentangRekap(e.target.value as "pekan" | "bulan" | "bebas");
                setKonfirmasiRekap(null);
              }}
              aria-label="Rentang rekap"
            >
              <option value="pekan">Sepekan terakhir</option>
              <option value="bulan">Bulan ini</option>
              <option value="bebas">Tanggal bebas</option>
            </select>
          </label>
          {rentangRekap === "bebas" && (
            <>
              <label style={{ flex: "1 1 150px" }}>
                Mulai
                <input
                  type="date"
                  className="masukan"
                  value={mulaiRekap}
                  onChange={(e) => { setMulaiRekap(e.target.value); setKonfirmasiRekap(null); }}
                  aria-label="Tanggal mulai rekap"
                />
              </label>
              <label style={{ flex: "1 1 150px" }}>
                Selesai
                <input
                  type="date"
                  className="masukan"
                  value={selesaiRekap}
                  onChange={(e) => { setSelesaiRekap(e.target.value); setKonfirmasiRekap(null); }}
                  aria-label="Tanggal selesai rekap"
                />
              </label>
            </>
          )}
          <label style={{ flex: "1 1 200px" }}>
            Penerima
            <PilihCari ariaLabel="Penerima rekap" nilai={santriRekap} onUbah={(v)=>{setSantriRekap(v);setKonfirmasiRekap(null);}} placeholder="Ketik nama atau NIS…" opsi={[{nilai:"semua",label:"Semua santri (wali bernomor)"},...semuaSantri.filter(s=>s.statusAktif).map(s=>({nilai:s.id,label:`${s.nama} · ${s.kelasNama}`,cari:`${s.nis??""} ${s.namaAyahWali}`}))]} />
          </label>
          <button
            type="button"
            className="tombol"
            disabled={sedangKirimRekap || !saklarWhatsapp}
            onClick={() => void tanganiKirimRekap()}
          >
            {sedangKirimRekap && <Putaran />}
            {konfirmasiRekap ? "Ya, kirim rekap" : "Kirim rekap"}
          </button>
          {konfirmasiRekap && (
            <button
              type="button"
              className="tombol tombol-sekunder"
              disabled={sedangKirimRekap}
              onClick={() => setKonfirmasiRekap(null)}
            >
              Batal
            </button>
          )}
        </div>
        {konfirmasiRekap && (
          <p className={ui.feedback} role="status" style={{ marginTop: 10 }}>
            {konfirmasiRekap}
          </p>
        )}
      </section>
      )}

      {/* ------------ 4) Akun: menu pilihan ------------ */}
      {tab === "akun" && bagianAkun === "menu" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Akun pengguna</h2>
        <p>Pilih bagian yang ingin dikelola.</p>
        <div>
          {DAFTAR_BAGIAN_AKUN.map((b) => (
            <Link key={b.kunci} href={b.href} className="tautan-baris">
              <span className={ui.rowLabel}>
                <Ikon nama={b.ikon} ukuran={19} />
                <span>
                  {b.label}
                  <small className={ui.caption} style={{ display: "block" }}>
                    {b.keterangan}
                  </small>
                </span>
              </span>
              <span className="baris-kanan">
                <Ikon nama="chevron-kanan" ukuran={16} />
              </span>
            </Link>
          ))}
        </div>
      </section>
      )}

      {tab === "akun" && bagianAkun !== "menu" && (
      <>
      <Link href="/admin?tab=akun" className="tautan-baris">
        <span className={ui.rowLabel}>
          <Ikon nama="panah-kiri" ukuran={19} /> Kembali ke menu Akun
        </span>
      </Link>

      {/* ------------ 4a) Membuat akun ------------ */}
      {bagianAkun === "buat" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Buat akun pengguna</h2>
        <p>
          Akun pengajar hifzh, pengajar diniyyah, pengajar
          ekstrakurikuler, dan musyrif dibuatkan
          admin di sini (wali juga dapat dibuatkan bila perlu; wali
          umumnya mendaftar sendiri di halaman Daftar). Sistem membuat
          kata sandi sementara yang kuat — serahkan langsung ke pemilik
          akun dan minta ia mengubahnya lewat halaman Akun setelah
          masuk pertama kali. Kredensial setiap akun yang dibuat juga
          tersimpan di menu Arsip Kredensial, khusus admin.
        </p>
        {akunBelumAktif && (
          <p className="pesan-galat" role="alert">
            Fitur belum aktif: kunci layanan Supabase belum dipasang di
            Cloudflare — langkah manual pemilik.
          </p>
        )}
        <div className="formulir" style={{ maxWidth: "100%" }}>
          <label>
            Nama pemilik akun
            <input
              type="text"
              className="masukan"
              value={namaAkun}
              onChange={(e) => setNamaAkun(e.target.value)}
              placeholder="Mis. Ust. Ahmad Fauzi"
            />
          </label>
          <label>
            Alamat surel
            <input
              type="email"
              className="masukan"
              value={emailAkun}
              onChange={(e) => setEmailAkun(e.target.value)}
              placeholder="nama@contoh.id"
            />
          </label>
          <label>
            Peran
            <select
              className="masukan"
              value={peranAkun}
              onChange={(e) => setPeranAkun(e.target.value as PeranAkunBaru)}
            >
              {PERAN_AKUN_BARU.map((p) => (
                <option key={p} value={p}>
                  {LABEL_PERAN[p]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="tombol"
            onClick={tanganiBuatAkun}
            disabled={sedangBuatAkun || !namaAkun.trim() || !emailAkun.trim()}
          >
            {sedangBuatAkun ? "Membuat akun…" : "Buat akun"}
          </button>
        </div>
        {pesanAkun && (
          <p className="pesan-galat" role="alert" style={{ marginTop: 10 }}>
            {pesanAkun}
          </p>
        )}
        {hasilAkun && (
          <div className={ui.credentialResult}>
            <p className="pesan-sukses" role="status">
              Akun dibuat untuk <strong>{hasilAkun.email}</strong>.
            </p>
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span style={{ flex: "1 1 200px" }}>
                  Surel: <strong>{hasilAkun.email}</strong>
                </span>
                <TombolSalin teks={hasilAkun.email} label="surel" />
              </div>
              <KredensialSandi sandi={hasilAkun.kataSandiSementara} label="Kata sandi sementara" />
            </div>
            {hasilAkun.arsipTercatat ? (
              <p className="catatan-kaki" style={{ marginTop: 8 }}>
                Kredensial ini juga tersimpan di menu Arsip
                Kredensial (hanya dapat dibuka admin), jadi
                dapat disalin lagi kapan pun. Serahkan ke pemilik akun;
                setelah masuk, ia dapat mengubah kata sandinya di
                halaman Akun.
              </p>
            ) : (
              <p className="pesan-galat" role="alert" style={{ marginTop: 8 }}>
                Akun berhasil dibuat, tetapi kredensialnya GAGAL
                dicatat ke arsip. Salin surel dan kata sandi di atas
                sekarang — setelah halaman ini ditutup, kata sandi
                sementara tidak dapat ditampilkan lagi.
              </p>
            )}
          </div>
        )}
      </section>


      )}

      {/* ------------ 4b) Peran guru (rangkap) ------------ */}
      {bagianAkun === "peran" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Peran rangkap pengajar</h2>
        <p>
          Satu akun staf dapat memegang beberapa peran sekaligus.
          Centang peran TAMBAHAN untuk tiap akun, lalu simpan —
          peran utamanya tidak perlu dicentang, dan peran admin
          tidak dapat diberikan sebagai peran tambahan. Centang
          Orang Tua / Wali untuk pengajar yang anaknya belajar di
          pondok ini, lalu tautkan akunnya ke anaknya di tab Wali:
          mode wali hanya menampilkan laporan anaknya, dan setoran,
          penilaian, ujian, catatan, serta kehadiran anaknya perlu
          diisi pengajar lain. Pemilik akun memilih peran yang
          sedang dipakai lewat pemilih Peran aktif di kerangka
          aplikasi; menu dan modul mengikuti peran aktif itu.
        </p>
        {contohRangkap && (
          <p className="catatan-kaki" role="status">
            Mode contoh: daftar di bawah ini fiksi dan tidak dapat
            diubah/disimpan. Hubungkan Supabase untuk mengatur peran
            rangkap akun asli.
          </p>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
          <button
            type="button"
            className="tombol tombol-sekunder"
            onClick={() => void muatRangkap()}
          >
            <Ikon nama="muat-ulang" ukuran={17} /> Muat ulang daftar
          </button>
        </div>
        {galatRangkap ? (
          <p className="pesan-galat" role="alert">{galatRangkap}</p>
        ) : daftarStafRangkap.length === 0 ? (
          <p>Belum ada akun staf, atau daftarnya masih dimuat.</p>
        ) : (
          <div className={ui.list}>
            {daftarStafRangkap.map((akun) => {
              const draf = drafRangkap[akun.id] ?? [];
              const berubah =
                draf.length !== akun.peranTambahan.length ||
                draf.some((p) => !akun.peranTambahan.includes(p));
              return (
                <div key={akun.id} className={ui.listCard}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <AvatarInisial nama={akun.nama} ukuran="kecil" />
                    <div style={{ flex: "1 1 180px" }}>
                      <div className="admin-nama-v2">{akun.nama}</div>
                      <div style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}>
                        Peran utama: {LABEL_PERAN[akun.peranUtama]}
                        {akun.peranTambahan.length > 0
                          ? ` · Tambahan: ${akun.peranTambahan.map((p) => LABEL_PERAN[p]).join(", ")}`
                          : " · Tanpa peran tambahan"}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="tombol tombol-kecil"
                      disabled={
                        contohRangkap ||
                        !berubah ||
                        simpanRangkapId !== null
                      }
                      onClick={() => void tanganiSimpanRangkap(akun)}
                    >
                      {simpanRangkapId === akun.id
                        ? "Menyimpan…"
                        : "Simpan peran rangkap"}
                    </button>
                  </div>
                  <fieldset
                    style={{
                      border: 0,
                      margin: "10px 0 0",
                      padding: 0,
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <legend
                      style={{
                        fontSize: "calc(12px * var(--skala-teks, 1))",
                        color: "var(--teks-redup)",
                        marginBottom: 6,
                        flexBasis: "100%",
                      }}
                    >
                      Peran tambahan {akun.nama}
                    </legend>
                    {PERAN_TAMBAHAN_BOLEH.map((peran) => {
                      const utama = peran === akun.peranUtama;
                      return (
                        <label
                          key={peran}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 10,
                            minHeight: 44,
                            padding: "8px 12px",
                            border: "1px solid var(--garis)",
                            borderRadius: 999,
                            fontSize: "calc(12.5px * var(--skala-teks, 1))",
                            lineHeight: 1.35,
                            overflowWrap: "normal",
                            wordBreak: "normal",
                            cursor:
                              utama || contohRangkap ? "default" : "pointer",
                            opacity: utama || contohRangkap ? 0.65 : 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={utama || draf.includes(peran)}
                            disabled={utama || contohRangkap}
                            onChange={() => alihDrafRangkap(akun.id, peran)}
                            aria-label={`Peran tambahan ${LABEL_PERAN[peran]} untuk ${akun.nama}`}
                            style={{
                              width: 18,
                              height: 18,
                              minHeight: 18,
                              padding: 0,
                              margin: 0,
                              flex: "none",
                            }}
                          />
                          <span style={{ minWidth: 0 }}>
                            {LABEL_PERAN[peran]}
                            {utama ? " (utama)" : ""}
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                </div>
              );
            })}
          </div>
        )}
        {pesanRangkap && (
          <p className="catatan-kaki" role="status" style={{ marginTop: 10 }}>
            {pesanRangkap}
          </p>
        )}
      </section>

      )}

      {/* ------------ 4c) Akun guru (khusus admin) ------------ */}
      {bagianAkun === "guru" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Unduh akun guru</h2>
        <p>
          Daftar email dan kata sandi semua guru (pengajar hifzh,
          pengajar diniyyah, pengajar ekstrakurikuler, musyrif)
          dalam satu berkas, agar admin
          tidak memberi satu-satu manual. Hanya Admin Utama yang
          dapat mengunduhnya — berkas gabungan ini khusus arsip
          admin, simpan di tempat aman dan jangan sebarkan ke guru
          atau grup. Untuk membagikan ke guru, pakai tombol Slip PDF
          atau Salin teks di baris guru yang bersangkutan, isinya
          akun guru itu saja.
        </p>
        <p className="catatan-kaki">
          Kata sandi yang tampil adalah sandi awal saat akun dibuat
          admin atau terakhir direset admin. Guru lama yang belum
          punya catatan ditandai perlu reset — tekan Reset sandi,
          sandi barunya langsung tercatat dan masuk unduhan.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
          <button type="button" className="tombol" disabled={!daftarGuru.length || !!sedangUnduhGuru} onClick={() => void unduhGuru("pdf")}>
            {sedangUnduhGuru === "pdf" ? "Membuat PDF…" : "Unduh PDF akun guru"}
          </button>
          <button type="button" className="tombol tombol-sekunder" disabled={!daftarGuru.length || !!sedangUnduhGuru} onClick={() => void unduhGuru("csv")}>
            {sedangUnduhGuru === "csv" ? "Membuat CSV…" : "Unduh CSV akun guru"}
          </button>
          <button type="button" className="tombol tombol-sekunder" onClick={() => void muatGuru()}>
            Muat ulang daftar
          </button>
        </div>
        {galatGuru ? (
          <p className="pesan-galat" role="alert">{galatGuru}</p>
        ) : daftarGuru.length === 0 ? (
          <p>Belum ada akun guru, atau daftarnya masih dimuat.</p>
        ) : (
          <div className={ui.list}>
            {daftarGuru.map((g) => (
              <div key={g.id} className={ui.listCard}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <AvatarInisial nama={g.nama} ukuran="kecil" />
                  <div style={{ flex: "1 1 180px" }}>
                    <div className="admin-nama-v2">{g.nama}</div>
                    <div style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}>
                      {(LABEL_PERAN as Record<string, string>)[g.peran] ?? g.peran} · {g.email || "email belum terbaca"}
                      {g.sandi ? "" : " · perlu reset (belum ada catatan sandi)"}
                    </div>
                  </div>
                  <button type="button" className="tombol tombol-kecil tombol-sekunder"
                    disabled={slipGuruId === g.id}
                    onClick={() => void unduhSlipGuru(g)}>
                    {slipGuruId === g.id ? "Membuat slip…" : "Slip PDF"}
                  </button>
                  <button type="button" className="tombol tombol-kecil tombol-sekunder"
                    onClick={() => void salinTeksGuru(g)}>
                    Salin teks
                  </button>
                  {!sumberContoh && (
                    <button type="button" className="tombol tombol-kecil tombol-sekunder"
                      disabled={resetGuruId === g.id}
                      onClick={() => void tanganiResetGuru(g)}>
                      {resetGuruId === g.id ? "Mereset…" : "Reset sandi"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {pesanGuru && <p className="catatan-kaki" role="status" style={{ marginTop: 10 }}>{pesanGuru}</p>}
      </section>

      )}

      {/* ------------ 4d) Penautan orang tua/wali ------------ */}
      {bagianAkun === "orangtua" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Penautan orang tua/wali</h2>
        <p>
          Orang tua mendaftar sendiri di halaman Daftar dan mengisi
          nomor WhatsApp-nya di sana; admin tidak membuatkan akunnya.
          Tugas admin di sini menautkan akun orang tua yang sudah
          terdaftar ke santri anaknya — wali hanya dapat melihat
          data santri yang tertaut ke akunnya. Nomor WhatsApp tiap
          wali juga dapat diperiksa dan diubah pada daftar di bawah.
        </p>
{isiPenautanOrangTua}
      </section>
      )}

      {/* ------------ 4e) Arsip kredensial (khusus admin) ------------ */}
      {/* ------------ 4e) Penautan pengajar-kelas ------------ */}
      {bagianAkun === "kelas" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Penautan pengajar–kelas</h2>
        <p>
          Tautkan tiap pengajar ke kelas yang ia ajar, per peran.
          Satu pengajar dapat memegang kelas berbeda untuk peran
          berbeda — misalnya mengajar diniyyah di Kelas 1 dan
          hifzh di Kelas 3. Pengajar hanya melihat dan mengisi
          santri kelas tautannya untuk modul itu, sehingga antar
          pengajar tidak saling melihat santri kelas lain. Admin
          tetap melihat semua santri, dan wali tetap hanya
          anaknya. Pengajar yang belum ditautkan tidak melihat
          santri apa pun sampai ditautkan di sini. Peran yang
          belum dimiliki akun diatur dulu di menu Peran Guru.
        </p>
        {contohRangkap && (
          <p className="catatan-kaki" role="status">
            Mode contoh: daftar dan centang di bawah ini fiksi
            untuk contoh tampilan dan tidak dapat disimpan.
            Hubungkan Supabase untuk menautkan pengajar asli.
          </p>
        )}
        {galatRangkap ? (
          <p className="pesan-galat" role="alert">{galatRangkap}</p>
        ) : daftarStafRangkap.filter((a) => a.peranUtama !== PERAN.ADMIN).length === 0 ? (
          <p>Belum ada akun pengajar, atau daftarnya masih dimuat.</p>
        ) : (
          <div className={ui.list}>
            {daftarStafRangkap
              .filter((akun) => akun.peranUtama !== PERAN.ADMIN)
              .map((akun) => {
                const peranDiajar = [
                  akun.peranUtama,
                  ...akun.peranTambahan,
                ].filter(
                  (peran) =>
                    peran === PERAN.PENGAJAR_HIFZH ||
                    peran === PERAN.PENGAJAR_DINIYYAH ||
                    peran === PERAN.PENGAJAR_EKSTRAKURIKULER ||
                    peran === PERAN.MUSYRIF,
                );
                const ringkasan = peranDiajar
                  .map((peran) => {
                    const terpilih = (drafKelas[akun.id]?.[peran] ?? [])
                      .map(
                        (id) =>
                          daftarKelas.find((k) => k.id === id)?.nama ?? id,
                      )
                      .join(", ");
                    return terpilih
                      ? `${LABEL_PERAN[peran].replace("Pengajar ", "")} ${terpilih}`
                      : null;
                  })
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div key={akun.id} className={ui.listCard}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <AvatarInisial nama={akun.nama} ukuran="kecil" />
                      <div style={{ flex: "1 1 180px" }}>
                        <div className="admin-nama-v2">{akun.nama}</div>
                        <div style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}>
                          Peran utama: {LABEL_PERAN[akun.peranUtama]}
                          {akun.peranTambahan.length > 0
                            ? ` · Tambahan: ${akun.peranTambahan.map((x) => LABEL_PERAN[x]).join(", ")}`
                            : " · Tanpa peran tambahan"}
                        </div>
                        <div style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}>
                          {ringkasan
                            ? `Tertaut: ${ringkasan}`
                            : "Belum ditautkan ke kelas mana pun"}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="tombol tombol-kecil"
                        disabled={contohRangkap || simpanKelasId === akun.id}
                        onClick={() => void tanganiSimpanKelas(akun)}
                      >
                        {simpanKelasId === akun.id
                          ? "Menyimpan…"
                          : "Simpan penautan"}
                      </button>
                    </div>
                    {peranDiajar.map((peran) => (
                      <fieldset
                        key={peran}
                        style={{
                          border: 0,
                          margin: "10px 0 0",
                          padding: 0,
                          display: "flex",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <legend
                          style={{
                            fontSize: "calc(12px * var(--skala-teks, 1))",
                            color: "var(--teks-redup)",
                            marginBottom: 6,
                            flexBasis: "100%",
                          }}
                        >
                          Kelas {LABEL_PERAN[peran]} {akun.nama}
                        </legend>
                        {daftarKelas.map((kelas) => {
                          const tercentang = (
                            drafKelas[akun.id]?.[peran] ?? []
                          ).includes(kelas.id);
                          return (
                            <label
                              key={kelas.id}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 10,
                                minHeight: 44,
                                padding: "8px 12px",
                                border: "1px solid var(--garis)",
                                borderRadius: 999,
                                fontSize: "calc(12.5px * var(--skala-teks, 1))",
                                lineHeight: 1.35,
                                overflowWrap: "normal",
                                wordBreak: "normal",
                                cursor: contohRangkap ? "default" : "pointer",
                                opacity: contohRangkap ? 0.85 : 1,
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={tercentang}
                                disabled={contohRangkap}
                                onChange={() =>
                                  alihDrafKelas(akun.id, peran, kelas.id)
                                }
                                aria-label={`${LABEL_PERAN[peran]} ${kelas.nama} untuk ${akun.nama}`}
                                style={{
                                  width: 18,
                                  height: 18,
                                  minHeight: 18,
                                  padding: 0,
                                  margin: 0,
                                  flex: "none",
                                }}
                              />
                              <span style={{ minWidth: 0 }}>{kelas.nama}</span>
                            </label>
                          );
                        })}
                      </fieldset>
                    ))}
                  </div>
                );
              })}
          </div>
        )}
        {pesanKelas && (
          <p className="catatan-kaki" role="status" style={{ marginTop: 10 }}>
            {pesanKelas}
          </p>
        )}
      </section>

      )}

      {bagianAkun === "arsip" && (
      <section className="admin-bagian admin-panel-v2">
        <h2>Arsip kredensial</h2>
        <p>
          Email dan kata sandi awal setiap akun yang dibuat admin
          tersimpan di sini, agar tidak hilang bila belum sempat
          diserahkan ke pemilik akun. Bagian ini hanya dapat dibuka
          Admin Utama — peran lain tidak dapat melihatnya sama sekali.
        </p>
        <p className="catatan-kaki">
          Yang tersimpan adalah kata sandi AWAL saat akun dibuat. Bila
          pemilik akun sudah mengganti kata sandinya sendiri, arsip
          ini tidak ikut berubah — kata sandi di arsip mungkin tidak
          lagi berlaku untuk masuk.
        </p>
        <div className={ui.listHeading}><h3>Daftar arsip</h3><button type="button" className="tombol tombol-sekunder" onClick={() => void muatArsip()} disabled={memuatArsip}><Ikon nama="muat-ulang" ukuran={17} /> Muat ulang</button></div>
        <label>Cari arsip<input type="search" value={cariArsip} onChange={e=>setCariArsip(e.target.value)} placeholder="Nama atau surel" /></label>
        {cariArsip && <button type="button" className="tombol tombol-sekunder" onClick={()=>setCariArsip("")}>Reset pencarian</button>}
        {memuatArsip ? <RangkaKartu /> : galatArsip ? (
          <p className="pesan-galat" role="alert">
            Arsip kredensial belum dapat dimuat: {galatArsip}
          </p>
        ) : daftarArsip.length === 0 ? (
          <p>
            Belum ada arsip kredensial. Kredensial akun pertama yang
            dibuat lewat menu Membuat Akun akan tercatat di sini.
          </p>
        ) : (
          <div className={ui.list}>
            {arsipTersaring.length === 0 && <p className={ui.empty}>Tidak ada arsip yang cocok.</p>}
            {arsipTersaring.map((a) => (
              <div
                key={a.id}
                className={ui.listCard}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <AvatarInisial nama={a.nama} ukuran="kecil" />
                  <div style={{ flex: "1 1 180px" }}>
                    <div className="admin-nama-v2">{a.nama}</div>
                    <div
                      style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}
                    >
                      {(LABEL_PERAN as Record<string, string>)[a.peran] ??
                        a.peran}{" "}
                      · Dicatat {formatTanggalWaktu(a.dibuatPada)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="tombol tombol-kecil tombol-sekunder"
                    aria-label={`Hapus arsip kredensial ${a.nama}`}
                    onClick={() => void tanganiHapusArsip(a)}
                  >
                    Hapus dari arsip
                  </button>
                </div>
                <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <span style={{ flex: "1 1 200px" }}>
                      Surel: <strong>{a.email}</strong>
                    </span>
                    <TombolSalin teks={a.email} label={`surel ${a.nama}`} />
                  </div>
                  <KredensialSandi sandi={a.sandi} label={`Kata sandi awal ${a.nama}`} />
                </div>
              </div>
            ))}
          </div>
        )}
        {pesanArsip && (
          <p className="catatan-kaki" role="status" style={{ marginTop: 10 }}>
            {pesanArsip}
          </p>
        )}
      </section>
      )}
      </>
      )}
      </>}
      </div>
    </div>
  );
}
