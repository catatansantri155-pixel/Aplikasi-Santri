/**
 * Anak sendiri pada akun pengajar yang juga wali.
 *
 * Satu akun dapat berperan pengajar sekaligus Orang Tua/Wali anak yang
 * belajar di pondok yang sama. Tautan resminya tetap tabel
 * `wali_santri` (profile_id -> santri_id), sama seperti wali biasa,
 * sehingga laporan dan notifikasi WhatsApp anak tetap sampai.
 *
 * Dua penjaga di lapisan data:
 * 1. Mode wali: daftar/detail/rekap hanya anak tertaut, walau RLS
 *    staf sebenarnya dapat melihat semua santri.
 * 2. Mode pengajar: setoran, nilai, ujian, catatan, dan kehadiran
 *    anak sendiri ditolak halus agar diisi pengajar lain. Admin
 *    tetap dapat mengoreksi. Database menegakkan aturan yang sama
 *    lewat trigger migrasi wali-rangkap, jadi jalur tulis lain pun
 *    tertutup.
 */
import { buatKlienBrowser } from "@/lib/supabase/client";
import { SEMUA_PERAN, type Peran } from "@/lib/peran";

export const PESAN_ANAK_SENDIRI =
  "Santri ini anak Anda sendiri, jadi setoran, penilaian, ujian, catatan, dan kehadirannya perlu diisi pengajar lain. Admin tetap dapat mengoreksi bila ada kekeliruan.";

function supabaseTerhubung(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

/**
 * Penanda mode contoh khusus uji tangkapan layar: id santri contoh
 * yang dianggap anak sendiri. Hanya dibaca bila env Supabase kosong,
 * jadi tidak berpengaruh sama sekali di produksi.
 */
function idAnakContoh(): string | null {
  try {
    return localStorage.getItem("santri.contohAnakSendiriId");
  } catch {
    return null;
  }
}

interface KonteksSaya {
  id: string;
  semuaPeran: Peran[];
  peranAktif: Peran;
  anakIds: Set<string>;
}

async function konteksSaya(): Promise<KonteksSaya | null> {
  if (!supabaseTerhubung()) {
    const anakId = idAnakContoh();
    if (!anakId) return null;
    let aktif: Peran = "pengajar_hifzh";
    try {
      if (localStorage.getItem("santri.peranAktif") === "wali") aktif = "wali";
    } catch {
      // abaikan
    }
    return {
      id: "contoh-ayah-pengajar",
      semuaPeran: ["pengajar_hifzh", "wali"],
      peranAktif: aktif,
      anakIds: new Set([anakId]),
    };
  }
  const supabase = buatKlienBrowser();
  const {
    data: { user }, error: galatAuth,
  } = await supabase.auth.getUser();
  if (galatAuth || !user) throw new Error("Sesi akun belum dapat diperiksa. Coba lagi.");
  let profil = await supabase
    .from("profiles")
    .select("peran, peran_tambahan")
    .eq("id", user.id)
    .maybeSingle();
  if (profil.error && (profil.error.code === "42703" || profil.error.code === "PGRST204" || /column .*does not exist/i.test(profil.error.message))) {
    // Migrasi peran_tambahan belum diterapkan: peran utama saja.
    profil = await supabase
      .from("profiles")
      .select("peran")
      .eq("id", user.id)
      .maybeSingle();
  }
  if (profil.error || !profil.data) throw new Error("Profil akun belum dapat diperiksa. Coba lagi.");
  const baris = profil.data as {
    peran: Peran;
    peran_tambahan?: Peran[] | null;
  };
  if (!SEMUA_PERAN.includes(baris.peran)) throw new Error("Peran akun belum valid.");
  const semuaPeran = [
    ...new Set<Peran>([
      baris.peran,
      ...(baris.peran_tambahan ?? []).filter((p) => SEMUA_PERAN.includes(p)),
    ]),
  ];
  let peranAktif = baris.peran;
  try {
    const tersimpan = localStorage.getItem("santri.peranAktif") as Peran | null;
    if (tersimpan && semuaPeran.includes(tersimpan)) peranAktif = tersimpan;
  } catch {
    // abaikan
  }
  const { data: tautan, error } = await supabase
    .from("wali_santri")
    .select("santri_id")
    .eq("profile_id", user.id);
  if (error) throw new Error("Tautan anak belum dapat dibaca. Coba lagi.");
  return {
    id: user.id,
    semuaPeran,
    peranAktif,
    anakIds: new Set((tautan ?? []).map((t) => String(t.santri_id))),
  };
}

/** Id anak tertaut akun ini (kosong bila bukan wali / mode contoh biasa). */
export async function ambilIdAnakSendiri(): Promise<Set<string>> {
  return (await konteksSaya())?.anakIds ?? new Set();
}

/**
 * Saringan mode wali: kembalikan set id anak tertaut bila peran AKTIF
 * adalah wali; null bila peran aktif lain (data staf seperti biasa).
 */
export async function saringanAnakModeWali(): Promise<Set<string> | null> {
  const konteks = await konteksSaya();
  if (!konteks || konteks.peranAktif !== "wali") return null;
  return konteks.anakIds;
}

/**
 * Tolak penulisan penilaian anak sendiri oleh orang tuanya.
 * Admin (utama/tambahan) dikecualikan agar tetap dapat mengoreksi.
 */
export async function pastikanBukanAnakSendiri(
  santriIds: string | string[],
): Promise<void> {
  const ids = Array.isArray(santriIds) ? santriIds : [santriIds];
  if (ids.length === 0) return;
  const konteks = await konteksSaya();
  if (!konteks || konteks.semuaPeran.includes("admin")) return;
  if (ids.some((id) => konteks.anakIds.has(id))) {
    throw new Error(PESAN_ANAK_SENDIRI);
  }
}

/**
 * Untuk isian massal (kehadiran kelas/sesi): pisahkan anak sendiri
 * agar santri lain tetap tersimpan, dan laporkan jumlah yang
 * dilewati supaya formulir dapat memberi tahu pengajar.
 */
export async function pisahkanAnakSendiri<T extends { santriId: string }>(
  entri: T[],
): Promise<{ entri: T[]; dilewatiAnakSendiri: number }> {
  const konteks = await konteksSaya();
  if (!konteks || konteks.semuaPeran.includes("admin")) {
    return { entri, dilewatiAnakSendiri: 0 };
  }
  const bersih = entri.filter((e) => !konteks.anakIds.has(e.santriId));
  return {
    entri: bersih,
    dilewatiAnakSendiri: entri.length - bersih.length,
  };
}

/**
 * Varian untuk ubah/hapus per id baris: baca santri_id baris itu
 * dulu, lalu terapkan aturan yang sama. Mode contoh: pemanggil
 * memeriksa gudang contohnya sendiri.
 */
export async function pastikanBukanAnakSendiriDariBaris(
  tabel: string,
  id: string,
): Promise<void> {
  if (!supabaseTerhubung()) return;
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from(tabel)
    .select("santri_id")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return; // baris tak terbaca: RLS/trigger tetap menjaga
  await pastikanBukanAnakSendiri(String(data.santri_id));
}
