/**
 * Lapisan data — ARSIP KREDENSIAL akun staf (perintah user 21 Nov 2026).
 *
 * Sumber kebenaran: tabel `arsip_kredensial` (migrasi
 * 20261121150200_arsip_kredensial.sql). Isinya email + kata sandi AWAL
 * setiap akun staf yang dibuat admin lewat route /api/admin/buat-akun,
 * agar kredensial tidak hilang bila admin lupa atau tidak sengaja
 * keluar halaman sebelum menyerahkannya ke pemilik akun.
 *
 * KEAMANAN:
 * - RLS di database membatasi select / insert / delete tabel ini
 *   HANYA untuk peran admin; peran lain tidak menerima satu baris pun.
 * - Halaman yang menampilkan arsip (panel Admin) sendiri digerbang
 *   PenjagaModul modul "admin" — khusus admin.
 * - Pencatatan utama berjalan DI SISI SERVER pada route buat-akun
 *   (kunci layanan), bukan dari fungsi file ini. Fungsi
 *   tambahArsipKredensial di sini disediakan untuk pola lapisan data
 *   yang seragam dan mode contoh; route tidak memanggilnya.
 * - Yang tersimpan adalah sandi AWAL saat akun dibuat. Bila pemilik
 *   akun mengganti sandinya sendiri, arsip tidak ikut berubah.
 *
 * POLA DATA (sama seperti lapisan data lain):
 * - Bila env Supabase BELUM terisi, fungsi memakai DATA CONTOH FIKSI
 *   di memori dan mengembalikan `sumberContoh: true`.
 * - Bila env terisi, fungsi membaca tabel lewat klien Supabase;
 *   akses tetap dibatasi RLS (admin saja).
 *
 * Halaman TIDAK boleh mengakses tabel / gudang contoh secara langsung;
 * selalu lewat fungsi di file ini.
 */
import { buatKlienBrowser } from "@/lib/supabase/client";
import { supabaseTerhubung, type HasilSantri } from "@/lib/data/santri";

/* ------------------------------------------------------------------ */
/* Tipe data                                                            */
/* ------------------------------------------------------------------ */

/** Satu entri arsip kredensial akun staf yang dibuat admin. */
export interface ArsipKredensial {
  id: string;
  /** Id profil akun yang dibuat; null bila profilnya sudah dihapus. */
  profileId: string | null;
  nama: string;
  email: string;
  /** Kata sandi AWAL saat akun dibuat (bukan sandi terkini pemilik). */
  sandi: string;
  /** Peran akun: pengajar_hifzh | pengajar_diniyyah | musyrif | wali. */
  peran: string;
  /** Waktu pencatatan (ISO timestamptz dari kolom created_at). */
  dibuatPada: string;
}

export interface ArsipKredensialBaru {
  profileId: string | null;
  nama: string;
  email: string;
  sandi: string;
  peran: string;
}

/* ------------------------------------------------------------------ */
/* DATA CONTOH FIKSI (hanya mode contoh)                                */
/* ------------------------------------------------------------------ */

const gudangArsipContoh: ArsipKredensial[] = [
  {
    id: "contoh-arsip-1",
    profileId: null,
    nama: "Ust. Farhan Hidayat (contoh)",
    email: "farhan.hidayat@contoh.id",
    sandi: "Contoh#Arsip123",
    peran: "pengajar_hifzh",
    dibuatPada: "2026-11-02T01:15:00.000Z",
  },
  {
    id: "contoh-arsip-2",
    profileId: null,
    nama: "Ustzh. Maryam Zahra (contoh)",
    email: "maryam.zahra@contoh.id",
    sandi: "Fiksi#Arsip456",
    peran: "pengajar_diniyyah",
    dibuatPada: "2026-11-03T02:40:00.000Z",
  },
];

let penomoranArsipContoh = 100;

/** Reset sandi mode contoh: perbarui entri arsip contoh di memori. */
export async function resetSandiArsipContoh(
  id: string,
  sandiBaru: string,
): Promise<HasilSantri<ArsipKredensial>> {
  const baris = gudangArsipContoh.find((a) => a.id === id);
  if (!baris) throw new Error("Entri arsip contoh tidak ditemukan.");
  baris.sandi = sandiBaru;
  baris.dibuatPada = new Date().toISOString();
  return { data: baris, sumberContoh: true };
}
function idArsipContohBaru(): string {
  penomoranArsipContoh += 1;
  return `contoh-arsip-${penomoranArsipContoh}`;
}

/* ------------------------------------------------------------------ */
/* Membaca arsip                                                        */
/* ------------------------------------------------------------------ */

interface BarisArsipDb {
  id: string;
  profile_id: string | null;
  nama: string;
  email: string;
  sandi: string;
  peran: string;
  created_at: string;
}

function barisDbKeArsip(b: BarisArsipDb): ArsipKredensial {
  return {
    id: b.id,
    profileId: b.profile_id ?? null,
    nama: b.nama,
    email: b.email,
    sandi: b.sandi,
    peran: b.peran,
    dibuatPada: b.created_at,
  };
}

/** Seluruh arsip kredensial, terbaru lebih dulu. Khusus admin (RLS). */
export async function ambilArsipKredensial(): Promise<
  HasilSantri<ArsipKredensial[]>
> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: dari gudang contoh di memori, terbaru lebih dulu.
    const data = [...gudangArsipContoh].sort((a, b) =>
      b.dibuatPada.localeCompare(a.dibuatPada),
    );
    return { data, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("arsip_kredensial")
    .select("id, profile_id, nama, email, sandi, peran, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(`Gagal membaca arsip kredensial: ${error.message}`);
  }
  return {
    data: (data as BarisArsipDb[]).map(barisDbKeArsip),
    sumberContoh: false,
  };
}

/* ------------------------------------------------------------------ */
/* Menambah & menghapus arsip                                           */
/* ------------------------------------------------------------------ */

/**
 * Catat satu kredensial ke arsip. Pada pemakaian nyata pencatatan
 * berjalan di sisi server (route /api/admin/buat-akun, kunci layanan)
 * supaya tidak bergantung pada sesi klien; fungsi ini melayani pola
 * lapisan data dan mode contoh. RLS tetap hanya mengizinkan admin.
 */
export async function tambahArsipKredensial(
  masukan: ArsipKredensialBaru,
): Promise<HasilSantri<ArsipKredensial>> {
  const nama = masukan.nama.trim();
  const email = masukan.email.trim();
  if (!nama) throw new Error("Nama pemilik akun wajib diisi.");
  if (!email) throw new Error("Alamat surel wajib diisi.");
  if (!masukan.sandi) throw new Error("Kata sandi wajib diisi.");

  if (!supabaseTerhubung()) {
    // MODE CONTOH: tulis ke gudang contoh di memori.
    const baris: ArsipKredensial = {
      id: idArsipContohBaru(),
      profileId: masukan.profileId,
      nama,
      email,
      sandi: masukan.sandi,
      peran: masukan.peran,
      dibuatPada: new Date().toISOString(),
    };
    gudangArsipContoh.unshift(baris);
    return { data: baris, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("arsip_kredensial")
    .insert({
      profile_id: masukan.profileId,
      nama,
      email,
      sandi: masukan.sandi,
      peran: masukan.peran,
    })
    .select("id, profile_id, nama, email, sandi, peran, created_at")
    .single();
  if (error) {
    throw new Error(`Gagal mencatat arsip kredensial: ${error.message}`);
  }
  return { data: barisDbKeArsip(data as BarisArsipDb), sumberContoh: false };
}

/** Hapus satu entri dari arsip (akunnya sendiri TIDAK ikut terhapus). */
export async function hapusArsipKredensial(
  id: string,
): Promise<HasilSantri<{ terhapus: boolean }>> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: hapus dari gudang contoh di memori.
    const indeks = gudangArsipContoh.findIndex((a) => a.id === id);
    if (indeks < 0) throw new Error("Entri arsip contoh tidak ditemukan.");
    gudangArsipContoh.splice(indeks, 1);
    return { data: { terhapus: true }, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("arsip_kredensial")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    throw new Error(`Gagal menghapus arsip kredensial: ${error.message}`);
  }
  if (!data || data.length === 0) {
    throw new Error(
      "Entri arsip tidak ditemukan, atau Anda tidak berhak menghapusnya (arsip hanya untuk Admin Utama).",
    );
  }
  return { data: { terhapus: true }, sumberContoh: false };
}
