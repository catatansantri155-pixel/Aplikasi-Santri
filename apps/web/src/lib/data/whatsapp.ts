/**
 * Lapisan data — LAPORAN WHATSAPP KE WALI (khusus admin).
 *
 * Aplikasi tidak pernah memanggil gateway WhatsApp langsung. Pemicu
 * database (migrasi 20261219150000_whatsapp_wali.sql) menulis antrean
 * ke `antrean_whatsapp` saat setoran/kehadiran disimpan, hanya bila
 * saklar `pengaturan_whatsapp.aktif` menyala dan wali punya nomor di
 * `wali_whatsapp`. Worker di server pondok mengirim antrean lewat
 * GOWA lokal. Ketiga tabel khusus admin (RLS).
 *
 * Mode contoh (env Supabase kosong): saklar mati, tanpa nomor/antrean;
 * perubahan hanya di memori halaman.
 */
import { buatKlienBrowser } from "@/lib/supabase/client";
import { supabaseTerhubung, type HasilSantri } from "@/lib/data/santri";
import { semuaTautanWaliContoh } from "@/lib/contoh/admin-contoh";

export interface NomorWali {
  profileId: string;
  nomor: string;
}

export type StatusAntreanWhatsapp = "antre" | "terkirim" | "gagal";
export type JenisAntreanWhatsapp =
  | "setoran" | "kehadiran" | "uji" | "perizinan" | "penilaian"
  | "ujian_diniyyah" | "ujian_hifzh" | "tagihan" | "pembayaran"
  | "catatan" | "kesehatan" | "olahraga" | "informasi" | "kalender"
  | "rekap" | "penilaian_ekstrakurikuler" | "ujian_ekstrakurikuler";

export interface AntreanWhatsapp {
  id: string;
  jenis: JenisAntreanWhatsapp;
  nomorTujuan: string;
  isi: string;
  status: StatusAntreanWhatsapp;
  percobaan: number;
  errorTerakhir: string | null;
  dibuatPada: string;
  terkirimPada: string | null;
  santriNama: string | null;
}

export const LABEL_JENIS_WHATSAPP: Record<JenisAntreanWhatsapp, string> = {
  setoran: "Setoran hifzh",
  kehadiran: "Kehadiran",
  uji: "Uji coba",
  perizinan: "Perizinan",
  penilaian: "Penilaian pelajaran",
  ujian_diniyyah: "Ujian diniyyah",
  ujian_hifzh: "Ujian hifzh",
  tagihan: "Tagihan",
  pembayaran: "Pembayaran",
  catatan: "Catatan musyrif",
  kesehatan: "Kesehatan",
  olahraga: "Kehadiran olahraga",
  informasi: "Informasi pondok",
  kalender: "Agenda pondok",
  rekap: "Rekap keseluruhan",
  penilaian_ekstrakurikuler: "Penilaian ekstrakurikuler",
  ujian_ekstrakurikuler: "Ujian ekstrakurikuler",
};

export const LABEL_STATUS_WHATSAPP: Record<StatusAntreanWhatsapp, string> = {
  antre: "Antre",
  terkirim: "Terkirim",
  gagal: "Gagal",
};

/**
 * Normalisasi nomor Indonesia ke format 62... Menerima 08..., +62...,
 * 62..., dengan spasi/strip/titik. Mengembalikan null bila tidak sah.
 */
export function normalisasiNomorWhatsapp(masukan: string): string | null {
  let digit = masukan.replace(/[^0-9]/g, "");
  if (digit.startsWith("0")) digit = `62${digit.slice(1)}`;
  else if (digit.startsWith("8")) digit = `62${digit}`;
  if (!/^62[0-9]{8,14}$/.test(digit)) return null;
  return digit;
}

/** Samarkan nomor untuk tampilan daftar: 62812•••7890. */
export function samarkanNomor(nomor: string): string {
  if (nomor.length <= 9) return nomor;
  return `${nomor.slice(0, 5)}•••${nomor.slice(-4)}`;
}

/* Mode contoh: keadaan di memori saja. */
let contohAktif = false;
const contohAntrean: AntreanWhatsapp[] = [];
const contohNomor = new Map<string, string>();

/** Saklar global kirim WhatsApp (bawaan mati). */
export async function ambilSaklarWhatsapp(): Promise<HasilSantri<boolean>> {
  if (!supabaseTerhubung()) return { data: contohAktif, sumberContoh: true };
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("pengaturan_whatsapp")
    .select("aktif")
    .eq("id", true)
    .maybeSingle();
  if (error) throw new Error(`Gagal membaca saklar WhatsApp: ${error.message}`);
  return { data: Boolean(data?.aktif), sumberContoh: false };
}

export async function aturSaklarWhatsapp(
  aktif: boolean,
): Promise<HasilSantri<boolean>> {
  if (!supabaseTerhubung()) {
    contohAktif = aktif;
    return { data: contohAktif, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data: pengguna } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("pengaturan_whatsapp")
    .upsert(
      {
        id: true,
        aktif,
        updated_at: new Date().toISOString(),
        updated_by: pengguna.user?.id ?? null,
      },
      { onConflict: "id" },
    );
  if (error) throw new Error(`Gagal mengubah saklar WhatsApp: ${error.message}`);
  return { data: aktif, sumberContoh: false };
}

/** Semua nomor WhatsApp wali yang tersimpan. */
export async function ambilNomorWali(): Promise<HasilSantri<NomorWali[]>> {
  if (!supabaseTerhubung()) {
    return {
      data: [...contohNomor].map(([profileId, nomor]) => ({ profileId, nomor })),
      sumberContoh: true,
    };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("wali_whatsapp")
    .select("profile_id, nomor");
  if (error) throw new Error(`Gagal membaca nomor WhatsApp wali: ${error.message}`);
  const baris = data as { profile_id: string; nomor: string }[];
  return {
    data: baris.map((b) => ({ profileId: b.profile_id, nomor: b.nomor })),
    sumberContoh: false,
  };
}

/** Simpan (atau kosongkan) nomor WhatsApp satu akun wali. */
export async function simpanNomorWali(
  profileId: string,
  masukan: string,
): Promise<HasilSantri<NomorWali | null>> {
  const bersih = masukan.trim();
  if (!bersih) {
    if (!supabaseTerhubung()) {
      contohNomor.delete(profileId);
      return { data: null, sumberContoh: true };
    }
    const supabase = buatKlienBrowser();
    const { error } = await supabase
      .from("wali_whatsapp")
      .delete()
      .eq("profile_id", profileId);
    if (error) throw new Error(`Gagal menghapus nomor WhatsApp: ${error.message}`);
    return { data: null, sumberContoh: false };
  }

  const nomor = normalisasiNomorWhatsapp(bersih);
  if (!nomor) {
    throw new Error(
      "Nomor WhatsApp tidak sah. Isi nomor Indonesia, mis. 0812 3456 7890.",
    );
  }
  if (!supabaseTerhubung()) {
    contohNomor.set(profileId, nomor);
    return { data: { profileId, nomor }, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { error } = await supabase
    .from("wali_whatsapp")
    .upsert(
      { profile_id: profileId, nomor, updated_at: new Date().toISOString() },
      { onConflict: "profile_id" },
    );
  if (error) throw new Error(`Gagal menyimpan nomor WhatsApp: ${error.message}`);
  return { data: { profileId, nomor }, sumberContoh: false };
}

/** Antrean WhatsApp terakhir (terbaru dulu). */
export async function ambilAntreanWhatsapp(
  batas = 20,
): Promise<HasilSantri<AntreanWhatsapp[]>> {
  if (!supabaseTerhubung()) return { data: contohAntrean.slice(0, batas), sumberContoh: true };
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("antrean_whatsapp")
    .select(
      "id, jenis, nomor_tujuan, isi, status, percobaan, error_terakhir, dibuat_pada, terkirim_pada, santri:santri_id ( nama )",
    )
    .order("dibuat_pada", { ascending: false })
    .limit(batas);
  if (error) throw new Error(`Gagal membaca antrean WhatsApp: ${error.message}`);
  const baris = data as unknown as {
    id: string;
    jenis: JenisAntreanWhatsapp;
    nomor_tujuan: string;
    isi: string;
    status: StatusAntreanWhatsapp;
    percobaan: number;
    error_terakhir: string | null;
    dibuat_pada: string;
    terkirim_pada: string | null;
    santri: { nama: string } | null;
  }[];
  return {
    data: baris.map((b) => ({
      id: b.id,
      jenis: b.jenis,
      nomorTujuan: b.nomor_tujuan,
      isi: b.isi,
      status: b.status,
      percobaan: b.percobaan,
      errorTerakhir: b.error_terakhir,
      dibuatPada: b.dibuat_pada,
      terkirimPada: b.terkirim_pada,
      santriNama: b.santri?.nama ?? null,
    })),
    sumberContoh: false,
  };
}

/** Jumlah pesan rekap yang akan diantrekan (wali bernomor). */
export async function hitungPenerimaRekapWhatsapp(
  santriId: string | null,
): Promise<HasilSantri<number>> {
  if (!supabaseTerhubung()) {
    // Mode contoh: hitung wali bernomor dari tautan contoh.
    const penerima = new Set(
      semuaTautanWaliContoh()
        .filter((t) => !santriId || t.santriId === santriId)
        .map((t) => t.profileId)
        .filter((id) => contohNomor.has(id)),
    );
    return { data: penerima.size, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase.rpc("hitung_penerima_rekap_whatsapp", {
    p_santri_id: santriId,
  });
  if (error) throw new Error(`Gagal menghitung penerima rekap: ${error.message}`);
  return { data: Number(data ?? 0), sumberContoh: false };
}

/**
 * Antrekan laporan rekap keseluruhan untuk rentang tanggal.
 * santriId null = semua santri aktif yang walinya bernomor.
 * Menghormati saklar di database; mengembalikan jumlah pesan.
 */
export async function kirimRekapWhatsapp(
  mulai: string,
  selesai: string,
  santriId: string | null,
): Promise<HasilSantri<number>> {
  if (!supabaseTerhubung()) {
    if (!contohAktif) throw new Error("Saklar laporan WhatsApp mati.");
    const { data: jumlah } = await hitungPenerimaRekapWhatsapp(santriId);
    for (let i = 0; i < jumlah; i += 1) {
      contohAntrean.unshift({
        id: `contoh-antrean-${contohAntrean.length + 1}`,
        jenis: "rekap",
        nomorTujuan: [...contohNomor.values()][i] ?? "",
        isi: `Rekap contoh ${mulai} s.d. ${selesai}`,
        status: "antre",
        percobaan: 0,
        errorTerakhir: null,
        dibuatPada: new Date().toISOString(),
        terkirimPada: null,
        santriNama: null,
      });
    }
    return { data: jumlah, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase.rpc("kirim_rekap_whatsapp", {
    p_mulai: mulai,
    p_selesai: selesai,
    p_santri_id: santriId,
  });
  if (error) throw new Error(error.message);
  return { data: Number(data ?? 0), sumberContoh: false };
}
