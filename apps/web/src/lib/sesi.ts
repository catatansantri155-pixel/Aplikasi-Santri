/**
 * Lapisan sesi — profil pengguna yang sedang login (Supabase Auth).
 *
 * Dipakai komponen tampilan (kerangka, beranda, paraf hifzh) untuk
 * mengetahui SIAPA yang sedang masuk beserta perannya, dibaca dari
 * tabel `profiles` berdasarkan id sesi (auth.uid()).
 *
 * MODE CONTOH (env Supabase kosong): selalu mengembalikan null —
 * perilaku berbasis data contoh di halaman/komponen tidak berubah.
 * Mode Supabase: mengembalikan null juga bila belum ada sesi, atau
 * sesi ada tetapi baris profilnya belum terdaftar di tabel profiles.
 */
import { buatKlienBrowser } from "@/lib/supabase/client";
import { supabaseTerhubung } from "@/lib/data/santri";
import { SEMUA_PERAN, type Peran } from "@/lib/peran";
import { denganBatasWaktu, PESAN_GALAT_SESI } from "@/lib/jaringan";

export interface ProfilLogin {
  id: string;
  nama: string;
  /** Peran AKTIF saat ini (pilihan tersimpan, atau peran utama). */
  peran: Peran;
  /** Peran utama dari kolom `profiles.peran`. */
  peranUtama: Peran;
  /** Peran utama + peran tambahan, unik, urutan dipertahankan. */
  semuaPeran: Peran[];
  nomorWhatsapp: string | null;
  email: string | null;
}

/** Kunci localStorage peran aktif pilihan pengguna (peran rangkap). */
export const KUNCI_PERAN_AKTIF = "santri.peranAktif";

/** Simpan peran aktif pilihan pengguna di perangkat ini. */
export function aturPeranAktif(peran: Peran): void {
  try {
    localStorage.setItem(KUNCI_PERAN_AKTIF, peran);
  } catch {
    // Storage tidak tersedia: peran aktif kembali ke peran utama.
  }
}

/**
 * Peran aktif: pilihan tersimpan bila termasuk semuaPeran pengguna,
 * selain itu peran utama.
 */
function bacaPeranAktif(semuaPeran: Peran[], peranUtama: Peran): Peran {
  try {
    const tersimpan = localStorage.getItem(KUNCI_PERAN_AKTIF) as Peran | null;
    if (tersimpan && semuaPeran.includes(tersimpan)) return tersimpan;
  } catch {
    // Storage tidak tersedia: pakai peran utama.
  }
  return peranUtama;
}

/**
 * Apakah galat query disebabkan kolom baru (`peran_tambahan` /
 * `nomor_whatsapp`) belum ada karena migrasi belum diterapkan?
 */
function apakahGalatKolomBelumAda(error: {
  code?: string;
  message: string;
}): boolean {
  if (error.code === "42703" || error.code === "PGRST204") return true;
  if (/column .* does not exist/i.test(error.message)) return true;
  return (
    /peran_tambahan|nomor_whatsapp/.test(error.message) &&
    /does not exist|schema cache|not found|could not find/i.test(
      error.message,
    )
  );
}

/** Data contoh tetap terpisah dari akun produksi. */
function profilContoh(): ProfilLogin | null {
    // MODE CONTOH: tidak ada sesi asli; pemanggil memakai data contoh.
    // Penanda lokal khusus uji tangkapan layar switch peran wali;
    // hanya dibaca tanpa env Supabase, inert di produksi.
    try {
      // Penanda uji menu gabungan peran rangkap (kasus Idris) dan
      // akun satu peran; inert di produksi seperti penanda wali.
      const contohRangkap = localStorage.getItem(
        "santri.contohProfilRangkap",
      );
      if (
        contohRangkap === "idris" ||
        contohRangkap === "rangkap" ||
        contohRangkap === "satu"
      ) {
        const semuaPeran: Peran[] =
          contohRangkap === "idris"
            ? ["pengajar_hifzh", "pengajar_diniyyah", "musyrif"]
            : contohRangkap === "rangkap"
              ? ["pengajar_hifzh", "pengajar_diniyyah"]
              : ["pengajar_diniyyah"];
        return {
          id: `contoh-${contohRangkap}`,
          nama: contohRangkap === "idris" ? "Idris (contoh)" : "Ustadz Contoh",
          peran: bacaPeranAktif(semuaPeran, semuaPeran[0]),
          peranUtama: semuaPeran[0],
          semuaPeran,
          nomorWhatsapp: null,
          email: null,
        };
      }
      if (localStorage.getItem("santri.contohProfilWali") === "1") {
        const semuaPeran: Peran[] = ["pengajar_hifzh", "wali"];
        return {
          id: "contoh-ayah-pengajar",
          nama: "Ustadz Contoh (ayah)",
          peran: bacaPeranAktif(semuaPeran, "pengajar_hifzh"),
          peranUtama: "pengajar_hifzh",
          semuaPeran,
          nomorWhatsapp: null,
          email: null,
        };
      }
    } catch {
      // abaikan
    }
    return null;
}

export type StatusProfil =
  | { status: "siap"; profil: ProfilLogin }
  | { status: "belum_masuk" | "belum_profil" | "gagal"; profil: null };

function sesiTidakSah(error: { name?: string; status?: number } | null | undefined): boolean {
  return error?.name === "AuthSessionMissingError" || error?.status === 401 || error?.status === 403;
}

async function bacaProfilServer(
  supabase: ReturnType<typeof buatKlienBrowser>,
  token: string,
  idSesi: string,
): Promise<StatusProfil> {
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError) return { status: sesiTidakSah(authError) ? "belum_masuk" : "gagal", profil: null };
  if (!user) return { status: "belum_masuk", profil: null };
  if (user.id !== idSesi) return { status: "gagal", profil: null };
  type BarisProfil = {
    id: string;
    nama: string;
    peran: Peran;
    peran_tambahan?: Peran[] | null;
  };
  let { data, error } = await supabase
    .from("profiles")
    .select("id, nama, peran, peran_tambahan")
    .eq("id", user.id)
    .maybeSingle();
  if (error && apakahGalatKolomBelumAda(error)) {
    // Migrasi kolom peran_tambahan belum diterapkan:
    // ulangi query lama agar UI tetap aman (peran tambahan kosong,
    // nomor WhatsApp null).
    ({ data, error } = await supabase
      .from("profiles")
      .select("id, nama, peran")
      .eq("id", user.id)
      .maybeSingle());
  }
  if (error) return { status: "gagal", profil: null };
  if (!data) return { status: "belum_profil", profil: null };
  const baris = data as BarisProfil;
  const peranUtama = baris.peran;
  if (baris.id !== idSesi || !SEMUA_PERAN.includes(peranUtama)) return { status: "gagal", profil: null };
  const semuaPeran: Peran[] = [
    ...new Set<Peran>([
      peranUtama,
      ...(baris.peran_tambahan ?? []).filter((peran) =>
        SEMUA_PERAN.includes(peran),
      ),
    ]),
  ];
  // Nomor pribadi dibaca lewat RPC tanpa parameter ID; tidak bisa
  // dipakai mengambil nomor akun lain. Selama migrasi belum terpasang,
  // fallback hanya membaca profil sendiri dan tidak mengganggu login.
  let nomorWhatsapp: string | null = null;
  if (semuaPeran.includes("wali")) {
    try {
      const hasilNomor = await denganBatasWaktu(supabase.rpc("nomor_whatsapp_saya"), 4_000);
      if (!hasilNomor.error && typeof hasilNomor.data === "string") {
        nomorWhatsapp = hasilNomor.data;
      } else if (hasilNomor.error?.code === "PGRST202" || hasilNomor.error?.code === "42883") {
        const lama = await denganBatasWaktu(supabase.from("profiles").select("nomor_whatsapp").eq("id", user.id).maybeSingle(), 4_000);
        if (!lama.error && typeof lama.data?.nomor_whatsapp === "string") nomorWhatsapp = lama.data.nomor_whatsapp;
      }
    } catch {
      // Nomor bukan syarat login; profil dan peran tetap sah.
    }
  }
  return { status: "siap", profil: {
    id: baris.id,
    nama: baris.nama,
    peran: bacaPeranAktif(semuaPeran, peranUtama),
    peranUtama,
    semuaPeran,
    nomorWhatsapp,
    email: user.email ?? null,
  }};
}

// Deduplikasi permintaan yang sedang berjalan untuk token yang sama.
// Tidak ada cache profil lintas navigasi, akun, atau pencabutan peran.
const profilBerjalan = new Map<string, Promise<StatusProfil>>();

export async function periksaProfilLogin(): Promise<StatusProfil> {
  if (!supabaseTerhubung()) {
    const profil = profilContoh();
    return profil ? { status: "siap", profil } : { status: "belum_masuk", profil: null };
  }
  try {
    const supabase = buatKlienBrowser();
    // getSession hanya untuk mengelompokkan pekerjaan; identitas & peran
    // selalu diverifikasi getUser dan queries ber-RLS.
    const { data: { session }, error } = await denganBatasWaktu(supabase.auth.getSession(), 15_000, PESAN_GALAT_SESI);
    if (error) return { status: sesiTidakSah(error) ? "belum_masuk" : "gagal", profil: null };
    if (!session) return { status: "belum_masuk", profil: null };
    const token = session.access_token;
    let pekerjaan = profilBerjalan.get(token);
    if (!pekerjaan) {
      const p = denganBatasWaktu(bacaProfilServer(supabase, token, session.user.id), 25_000, PESAN_GALAT_SESI);
      pekerjaan = p.finally(() => { profilBerjalan.delete(token); });
      profilBerjalan.set(token, pekerjaan);
    }
    const hasil = await pekerjaan;
    // Jangan tampilkan profil dari akun yang telah berubah selama fetch.
    const kini = await denganBatasWaktu(supabase.auth.getSession(), 15_000, PESAN_GALAT_SESI);
    if (kini.error || kini.data.session?.user.id !== session.user.id)
      return { status: "gagal", profil: null };
    if (hasil.status !== "siap") return hasil;
    const profil = hasil.profil;
    return { status: "siap", profil: { ...profil, peran: bacaPeranAktif(profil.semuaPeran, profil.peranUtama) } };
  } catch {
    return { status: "gagal", profil: null };
  }
}

/** Pemanggil lama tetap mendapat profil atau null, bukan promise rejection. */
export async function ambilProfilLogin(): Promise<ProfilLogin | null> {
  return (await periksaProfilLogin()).profil;
}

/**
 * Kunci sessionStorage penanda "sesi ada tetapi profil belum
 * disiapkan" (audit Fase 1): penjaga kerangka menyetelnya sebelum
 * mengarahkan pengguna ke /login, dan halaman login membacanya sekali
 * untuk menampilkan pesan khusus, lalu menghapusnya.
 */
export const KUNCI_PENANDA_PROFIL_BELUM_DISIAPKAN =
  "aplikasi-santri:profil-belum-disiapkan";

/**
 * Apakah ada sesi Auth yang aktif (tanpa peduli baris profilnya)?
 * Membedakan dua keadaan yang selama ini tercampur di ambilProfilLogin
 * (sama-sama null): "belum masuk sama sekali" dan "sudah masuk tetapi
 * akses/profilnya belum disiapkan admin".
 */
export async function adaSesiAktif(): Promise<boolean> {
  if (!supabaseTerhubung()) return false;
  try {
    const {
      data: { user },
    } = await buatKlienBrowser().auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

/**
 * Akhiri sesi login (Supabase signOut). Dipakai halaman Akun; komponen
 * InfoPengguna di kerangka memakai mekanisme yang sama. Kegagalan
 * jaringan diabaikan: pemanggil tetap mengarahkan ke /login dan
 * penjaga kerangka memeriksa ulang sesi di sana.
 */
export async function keluarDariSesi(): Promise<void> {
  if (!supabaseTerhubung()) return;
  try {
    await buatKlienBrowser().auth.signOut();
  } catch {
    // Lihat catatan di atas — sesi tampilan tetap dianggap selesai.
  }
}

/* ------------------------------------------------------------------ */
/* Sambutan & pendaftaran wali (keputusan user 4 Nov 2026)             */
/* ------------------------------------------------------------------ */

/**
 * Kunci localStorage penanda halaman sambutan (/sambutan) sudah
 * selesai/dilewati di perangkat ini. Gerbangnya ada di halaman login:
 * pengunjung tanpa sesi yang belum punya penanda ini dialihkan ke
 * /sambutan dulu. Nilainya persis "santri.sambutan.selesai" (nama
 * kunci disepakati pada rancangan fitur).
 */
export const KUNCI_SAMBUTAN_SELESAI = "santri.sambutan.selesai";

/**
 * Kunci localStorage pendaftaran wali yang menunggu konfirmasi surel.
 * Jalur /daftar: bila signUp tidak langsung menghasilkan sesi
 * (konfirmasi surel aktif), nama dan nomor WhatsApp wali disimpan di
 * sini; setelah masuk
 * pertama kali, halaman login melengkapi baris profiles dari penanda
 * ini (lihat cobaLengkapiProfilWaliTertunda). Isi: JSON
 * {nama, email, nomor_whatsapp}.
 */
export const KUNCI_DAFTAR_WALI_TERTUNDA = "santri.daftarWali";

/** Penanda sambutan di perangkat ini; false bila storage tak tersedia. */
export function sambutanSudahSelesai(): boolean {
  try {
    return localStorage.getItem(KUNCI_SAMBUTAN_SELESAI) === "1";
  } catch {
    return false;
  }
}

/** Lengkapi profil dari sesi terverifikasi di server; tidak bergantung penanda perangkat. */
export async function cobaLengkapiProfilWaliTertunda(): Promise<boolean> {
  if (!supabaseTerhubung()) return false;
  const { data, error } = await buatKlienBrowser().rpc("pastikan_profil_wali");
  if (error || data !== true) return false;
  try {
    localStorage.removeItem(KUNCI_DAFTAR_WALI_TERTUNDA);
  } catch {
    /* Opsional, bukan syarat profil. */
  }
  return true;
}
