/**
 * Lapisan data — PERAN RANGKAP PENGAJAR (tab Akun panel admin).
 *
 * Satu akun staf dapat memegang lebih dari satu peran pengajar:
 * peran UTAMA tetap di kolom `profiles.peran`, peran TAMBAHAN
 * disimpan admin di kolom `profiles.peran_tambahan` (array peran).
 * Pengguna memilih peran yang sedang dipakai lewat pemilih "Peran
 * aktif" di kerangka (components/InfoPengguna.tsx + lib/sesi.ts).
 *
 * Aturan yang dijaga lapisan ini:
 * - Daftar hanya akun staf (profiles.peran != 'wali').
 * - Peran tambahan yang boleh diberikan: pengajar/musyrif (hifzh,
 *   diniyyah, ekstrakurikuler, musyrif) DAN wali — untuk pengajar
 *   yang anaknya belajar di pondok yang sama; admin kemudian
 *   menautkan akun itu ke anaknya di tab Wali. TIDAK PERNAH admin,
 *   dan tidak mengulang peran utama akun itu sendiri.
 * - Penegakan asli tetap RLS: baca profiles untuk staf, ubah profil
 *   orang lain hanya admin (kebijakan profiles_ubah di 0003_rls.sql);
 *   gerbang tampilan panel admin ada di lib/akses.ts (modul "admin").
 *
 * MODE CONTOH (env Supabase kosong): mengembalikan daftar fiksi dan
 * simpan tidak menulis ke mana pun; UI menampilkan contoh dalam
 * keadaan nonaktif agar tidak dikira data asli.
 *
 * Bila kolom `peran_tambahan` BELUM ADA (migrasi peran rangkap belum
 * diterapkan), baca/simpan melempar pesan migrasi yang jelas —
 * bukan galat PostgREST mentah — dan panel tetap dapat dipakai
 * untuk urusan lain.
 */
import { buatKlienBrowser } from "@/lib/supabase/client";
import { supabaseTerhubung, type HasilSantri } from "@/lib/data/santri";
import { PERAN, type Peran } from "@/lib/peran";

/** Peran yang boleh diberikan sebagai peran tambahan (rangkap). */
export const PERAN_TAMBAHAN_BOLEH = [
  PERAN.PENGAJAR_HIFZH,
  PERAN.PENGAJAR_DINIYYAH,
  PERAN.PENGAJAR_EKSTRAKURIKULER,
  PERAN.MUSYRIF,
  PERAN.WALI,
] as const;

export type PeranTambahan = (typeof PERAN_TAMBAHAN_BOLEH)[number];

/** Satu akun staf beserta peran utama & peran tambahannya. */
export interface AkunStafPeranRangkap {
  id: string;
  nama: string;
  peranUtama: Peran;
  peranTambahan: PeranTambahan[];
}

/** Pesan baku bila migrasi kolom peran_tambahan belum diterapkan. */
export const PESAN_MIGRASI_PERAN_TAMBAHAN =
  "Kolom peran_tambahan belum ada di database — migrasi peran " +
  "rangkap belum diterapkan. Peran rangkap belum dapat dibaca/" +
  "disimpan; terapkan migrasinya terlebih dahulu, lalu muat ulang " +
  "halaman ini.";

/**
 * True bila galat menandakan kolom peran_tambahan belum ada:
 * 42703 (undefined_column), PGRST204 (kolom tidak ada di schema
 * cache PostgREST), atau pesan sejenis — pola sama dengan
 * apakahGalatKolomBelumAda di lib/sesi.ts.
 */
function apakahKolomPeranTambahanBelumAda(galat: {
  code?: string;
  message: string;
}): boolean {
  if (galat.code === "42703" || galat.code === "PGRST204") return true;
  if (/column .* does not exist/i.test(galat.message)) return true;
  return (
    /peran_tambahan/.test(galat.message) &&
    /does not exist|schema cache|not found|could not find/i.test(
      galat.message,
    )
  );
}

/** Saring pilihan menjadi peran tambahan yang sah untuk satu akun. */
function bersihkanPeranTambahan(
  peranUtama: Peran,
  pilihan: readonly Peran[],
): PeranTambahan[] {
  // Urutan mengikuti PERAN_TAMBAHAN_BOLEH agar tersimpan rapi;
  // peran utama, admin, dan duplikat otomatis tersisih.
  return PERAN_TAMBAHAN_BOLEH.filter(
    (peran) => peran !== peranUtama && pilihan.includes(peran),
  );
}

/** Contoh fiksi mode contoh (ditampilkan nonaktif oleh UI). */
const AKUN_STAF_CONTOH: AkunStafPeranRangkap[] = [
  {
    id: "contoh-staf-1",
    nama: "Ust. Fulan Contoh",
    peranUtama: PERAN.PENGAJAR_HIFZH,
    peranTambahan: [PERAN.PENGAJAR_EKSTRAKURIKULER, PERAN.WALI],
  },
  {
    id: "contoh-staf-2",
    nama: "Ustzh. Fulanah Contoh",
    peranUtama: PERAN.PENGAJAR_DINIYYAH,
    peranTambahan: [],
  },
  {
    id: "contoh-staf-3",
    nama: "Admin Contoh",
    peranUtama: PERAN.ADMIN,
    peranTambahan: [],
  },
];

/**
 * Daftar akun staf (peran utama bukan wali) beserta peran
 * tambahannya, terurut nama. Melempar PESAN_MIGRASI_PERAN_TAMBAHAN
 * bila kolomnya belum ada.
 */
export async function ambilAkunStafPeranRangkap(): Promise<
  HasilSantri<AkunStafPeranRangkap[]>
> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: daftar fiksi; UI menampilkannya nonaktif.
    return {
      data: AKUN_STAF_CONTOH.map((a) => ({
        ...a,
        peranTambahan: [...a.peranTambahan],
      })),
      sumberContoh: true,
    };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, nama, peran, peran_tambahan")
    .neq("peran", PERAN.WALI)
    .order("nama", { ascending: true });
  if (error) {
    if (apakahKolomPeranTambahanBelumAda(error)) {
      throw new Error(PESAN_MIGRASI_PERAN_TAMBAHAN);
    }
    throw new Error(`Gagal membaca daftar akun staf: ${error.message}`);
  }
  const baris = data as {
    id: string;
    nama: string;
    peran: Peran;
    peran_tambahan: Peran[] | null;
  }[];
  return {
    data: baris.map((b) => ({
      id: b.id,
      nama: b.nama,
      peranUtama: b.peran,
      peranTambahan: bersihkanPeranTambahan(b.peran, b.peran_tambahan ?? []),
    })),
    sumberContoh: false,
  };
}

/**
 * Simpan peran tambahan satu akun staf ke profiles.peran_tambahan.
 * Pilihan dibersihkan dulu (tanpa peran utama, tanpa admin,
 * tanpa duplikat). Mengembalikan daftar bersih yang tersimpan.
 */
export async function simpanPeranTambahan(
  akun: Pick<AkunStafPeranRangkap, "id" | "peranUtama">,
  pilihan: readonly Peran[],
): Promise<HasilSantri<PeranTambahan[]>> {
  const bersih = bersihkanPeranTambahan(akun.peranUtama, pilihan);
  if (!supabaseTerhubung()) {
    // MODE CONTOH: tidak menulis ke mana pun; UI menonaktifkan
    // tombol simpan, jadi jalur ini hanya pengaman.
    return { data: bersih, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("profiles")
    .update({ peran_tambahan: bersih })
    .eq("id", akun.id)
    .neq("peran", PERAN.WALI)
    .select("id, peran, peran_tambahan")
    .maybeSingle();
  if (error) {
    if (apakahKolomPeranTambahanBelumAda(error)) {
      throw new Error(PESAN_MIGRASI_PERAN_TAMBAHAN);
    }
    throw new Error(`Gagal menyimpan peran rangkap: ${error.message}`);
  }
  if (!data) {
    throw new Error(
      "Akun staf tidak ditemukan (atau bukan akun staf), peran rangkap tidak tersimpan.",
    );
  }
  const baris = data as { peran: Peran; peran_tambahan: Peran[] | null };
  return {
    data: bersihkanPeranTambahan(baris.peran, baris.peran_tambahan ?? []),
    sumberContoh: false,
  };
}
