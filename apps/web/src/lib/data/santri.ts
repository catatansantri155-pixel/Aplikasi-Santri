/**
 * Lapisan data — SANTRI & KELAS (Jalur C, Tahap 2).
 *
 * POLA WAJIB tahap ini (data contoh):
 * - Bila env Supabase (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY)
 *   BELUM terisi, semua fungsi di file ini mengembalikan DATA CONTOH FIKSI
 *   dari src/lib/contoh/ dan menandai hasilnya dengan `sumberContoh: true`,
 *   agar halaman tetap bisa dirender & diuji sebelum proyek Supabase dibuat
 *   (Tahap 3).
 * - Bila env terisi, fungsi membaca tabel asli lewat klien Supabase
 *   (src/lib/supabase/client.ts); aksesnya tetap dibatasi RLS di database —
 *   staf melihat semua santri, wali hanya anaknya sendiri.
 *
 * Halaman TIDAK boleh membaca tabel / data contoh secara langsung;
 * selalu lewat fungsi di file ini.
 */
import { semuaBaris } from "@/lib/data/halaman";
import { buatKlienBrowser } from "@/lib/supabase/client";
import { KELAS_CONTOH, SANTRI_CONTOH } from "@/lib/contoh/santri-contoh";
import { saringanAnakModeWali } from "@/lib/data/anak-sendiri";
import type { PeranTautanKelas } from "@/lib/data/peran-rangkap";

/** True bila env Supabase belum terisi → aplikasi berjalan dalam mode contoh. */
export function supabaseTerhubung(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export interface KelasRingkasan {
  id: string;
  tingkat: number;
  nama: string;
}

export interface Santri {
  id: string;
  nama: string;
  namaAyahWali: string;
  kelasId: string;
  kelasTingkat: number;
  kelasNama: string;
  nis: string | null;
  statusAktif: boolean;
}

export interface HasilSantri<T> {
  data: T;
  /** True bila data berasal dari data contoh (env Supabase belum terisi). */
  sumberContoh: boolean;
}

function santriContohKeSantri(): Santri[] {
  return SANTRI_CONTOH.filter((s) => s.statusAktif).map((s) => {
    const kelas = KELAS_CONTOH.find((k) => k.id === s.kelasId);
    return {
      id: s.id,
      nama: s.nama,
      namaAyahWali: s.namaAyahWali,
      kelasId: s.kelasId,
      kelasTingkat: kelas?.tingkat ?? 0,
      kelasNama: kelas?.nama ?? "Tanpa Kelas",
      nis: s.nis,
      statusAktif: s.statusAktif,
    };
  });
}

interface BarisSantriDb {
  id: string;
  nama: string;
  nama_ayah_wali: string;
  kelas_id: string;
  nis: string | null;
  status_aktif: boolean;
  kelas: { id: string; tingkat: number; nama: string } | null;
}

function barisDbKeSantri(baris: BarisSantriDb): Santri {
  return {
    id: baris.id,
    nama: baris.nama,
    namaAyahWali: baris.nama_ayah_wali,
    kelasId: baris.kelas_id,
    kelasTingkat: baris.kelas?.tingkat ?? 0,
    kelasNama: baris.kelas?.nama ?? "Tanpa Kelas",
    nis: baris.nis,
    statusAktif: baris.status_aktif,
  };
}

const PILIHAN_SANTRI =
  "id, nama, nama_ayah_wali, kelas_id, nis, status_aktif, kelas:kelas_id ( id, tingkat, nama )";

/**
 * Saringan kelas tautan saya untuk satu modul (penautan
 * pengajar-kelas 21 Des 2026): himpunan id kelas yang boleh saya
 * isi untuk peran modul itu, atau null bila tanpa saringan
 * (admin, mode contoh, atau tabel pengajar_kelas belum ada —
 * deploy sebelum migrasi tidak boleh mengunci aplikasi).
 * Pengajar tanpa tautan untuk peran itu: himpunan kosong.
 * Kegagalan membaca profil/tautan FAIL-CLOSED (himpunan kosong):
 * pemilih tidak boleh menampilkan santri kelas lain hanya karena
 * saringan gagal dimuat (audit fungsional 27 Des 2026).
 */
export async function saringanKelasModulSaya(
  peranModul: PeranTautanKelas | readonly PeranTautanKelas[],
): Promise<Set<string> | null> {
  if (!supabaseTerhubung()) return null;
  try {
    const supabase = buatKlienBrowser();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return new Set();
    const profil = await supabase
      .from("profiles")
      .select("peran, peran_tambahan")
      .eq("id", user.id)
      .maybeSingle();
    const barisProfil = profil.data as {
      peran: string;
      peran_tambahan: string[] | null;
    } | null;
    if (!barisProfil) return new Set();
    const semuaPeran = [
      barisProfil.peran,
      ...(barisProfil.peran_tambahan ?? []),
    ];
    if (semuaPeran.includes("admin")) return null;
    const peranDicari = (
      Array.isArray(peranModul) ? peranModul : [peranModul]
    ).filter((peran) => semuaPeran.includes(peran));
    if (peranDicari.length === 0) return new Set();
    const tautan = await supabase
      .from("pengajar_kelas")
      .select("kelas_id")
      .eq("profile_id", user.id)
      .in("peran", peranDicari);
    if (tautan.error) {
      // Tabel belum ada (deploy sebelum migrasi): jangan kunci.
      // Galat lain: fail-closed, jangan tampilkan semua santri.
      const kode = (tautan.error as { code?: string }).code;
      return kode === "PGRST205" || kode === "42P01" ? null : new Set();
    }
    return new Set(
      (tautan.data as { kelas_id: string }[]).map((b) => b.kelas_id),
    );
  } catch {
    return new Set();
  }
}

/**
 * Daftar semua santri aktif, terurut nama, lengkap dengan kelasnya.
 * Bila peranModul diisi, daftar disaring ke kelas tautan saya
 * untuk modul itu (pemilih santri modul tidak menampilkan kelas
 * peran lain yang simpanannya akan ditolak RLS).
 */
export async function ambilDaftarSantri(
  peranModul?: PeranTautanKelas | readonly PeranTautanKelas[],
): Promise<HasilSantri<Santri[]>> {
  // Mode wali pada akun rangkap pengajar+wali: hanya anak tertaut,
  // walau RLS staf dapat melihat semua santri.
  const saringan = await saringanAnakModeWali();
  if (!supabaseTerhubung()) {
    // MODE CONTOH: env Supabase belum terisi → data fiksi dari src/lib/contoh/.
    const semua = santriContohKeSantri();
    return {
      data: saringan ? semua.filter((x) => saringan.has(x.id)) : semua,
      sumberContoh: true,
    };
  }
  const supabase = buatKlienBrowser();
  const kelasModul = peranModul ? await saringanKelasModulSaya(peranModul) : null;
  if (saringan?.size === 0 || kelasModul?.size === 0) return { data: [], sumberContoh: false };
  const data = await semuaBaris<BarisSantriDb>(() => {
    let query = supabase.from("santri").select(PILIHAN_SANTRI, { count: "exact" }).eq("status_aktif", true);
    // Hindari mengambil semua santri untuk wali rangkap/kelas pengajar.
    // Tetap saring hasil untuk kasus daftar ID yang sangat panjang.
    if (saringan && saringan.size <= 50) query = query.in("id", [...saringan]);
    if (kelasModul && kelasModul.size <= 50) query = query.in("kelas_id", [...kelasModul]);
    return query.order("nama").order("id");
  });
  const semua = (data as unknown as BarisSantriDb[]).map(barisDbKeSantri);
  return {
    data: semua.filter(
      (x) =>
        (!saringan || saringan.has(x.id)) &&
        (!kelasModul || kelasModul.has(x.kelasId)),
    ),
    sumberContoh: false,
  };
}

/** Daftar santri yang sudah dikelompokkan per tingkat kelas (1, 2, 3). */
export async function ambilSantriPerKelas(): Promise<
  HasilSantri<{ kelas: KelasRingkasan; santri: Santri[] }[]>
> {
  const hasil = await ambilDaftarSantri();
  const kelompok = new Map<
    number,
    { kelas: KelasRingkasan; santri: Santri[] }
  >();
  for (const s of hasil.data) {
    const kunci = s.kelasTingkat;
    if (!kelompok.has(kunci)) {
      kelompok.set(kunci, {
        kelas: { id: s.kelasId, tingkat: s.kelasTingkat, nama: s.kelasNama },
        santri: [],
      });
    }
    kelompok.get(kunci)?.santri.push(s);
  }
  return {
    data: [...kelompok.values()].sort(
      (a, b) => a.kelas.tingkat - b.kelas.tingkat,
    ),
    sumberContoh: hasil.sumberContoh,
  };
}

/** Detail satu santri; null bila tidak ditemukan / tidak boleh dilihat (RLS). */
export async function ambilDetailSantri(
  id: string,
): Promise<HasilSantri<Santri | null>> {
  const saringan = await saringanAnakModeWali();
  if (saringan && !saringan.has(id)) {
    return { data: null, sumberContoh: !supabaseTerhubung() };
  }
  if (!supabaseTerhubung()) {
    // MODE CONTOH: cari di data fiksi.
    const ditemukan = santriContohKeSantri().find((s) => s.id === id) ?? null;
    return { data: ditemukan, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("santri")
    .select(PILIHAN_SANTRI)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error(`Gagal membaca detail santri: ${error.message}`);
  }
  return {
    data: data ? barisDbKeSantri(data as unknown as BarisSantriDb) : null,
    sumberContoh: false,
  };
}

/**
 * Pencarian santri secara lokal (dipakai halaman daftar): cocok pada nama
 * santri ATAU nama ayah/wali, tidak peka huruf besar/kecil.
 */
export function cariSantri(daftar: Santri[], kataKunci: string): Santri[] {
  const kata = kataKunci.trim().toLowerCase();
  if (!kata) return daftar;
  return daftar.filter(
    (s) =>
      s.nama.toLowerCase().includes(kata) ||
      s.namaAyahWali.toLowerCase().includes(kata),
  );
}
