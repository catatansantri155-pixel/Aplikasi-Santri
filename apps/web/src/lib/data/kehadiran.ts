/**
 * Lapisan data — KEHADIRAN (Jalur C, Tahap 2).
 *
 * POLA WAJIB tahap ini (data contoh):
 * - Bila env Supabase BELUM terisi, semua fungsi memakai DATA CONTOH FIKSI
 *   dari src/lib/contoh/ (disimpan sementara di memori; hilang saat muat
 *   ulang penuh) dan mengembalikan `sumberContoh: true`.
 * - Bila env terisi, fungsi memakai tabel `kehadiran`, `jadwal_sesi`, dan
 *   RPC `revisi_kehadiran` lewat klien Supabase
 *   (src/lib/supabase/client.ts). Perubahan status TIDAK PERNAH lewat
 *   update tabel langsung — di database hanya prosedur revisi_kehadiran()
 *   (khusus admin, alasan wajib, menulis log) yang boleh mengubah status;
 *   penjaga itu ditegakkan pemicu di 0003_rls.sql, bukan di sini.
 *
 * Halaman TIDAK boleh mengakses tabel / gudang contoh secara langsung;
 * selalu lewat fungsi di file ini.
 */
import { tanggalKehadiranValid } from "@/lib/kehadiran-konteks";
import { PESAN_ANAK_SENDIRI, pisahkanAnakSendiri } from "@/lib/data/anak-sendiri";
import { semuaBaris } from "@/lib/data/halaman";
import { buatKlienBrowser } from "@/lib/supabase/client";
import { supabaseTerhubung, type HasilSantri } from "@/lib/data/santri";
import { JADWAL_CONTOH, KELAS_CONTOH } from "@/lib/contoh/santri-contoh";
import {
  idKehadiranContohBaru,
  revisiKehadiranContoh,
  semuaKehadiranContoh,
  semuaLogRevisiContoh,
  simpanKehadiranContoh,
  type KehadiranContoh,
} from "@/lib/contoh/kehadiran-contoh";

/* Peran mengikuti enum `peran` di database (0001_schema.sql).
   src/lib/peran.ts sudah diselaraskan induk pada 2 Nov 2026 (nilai "wali",
   sebelumnya "orang_tua") sehingga keduanya kini sama. */
export type PeranDb =
  | "admin"
  | "pengajar_hifzh"
  | "pengajar_diniyyah"
  | "pengajar_ekstrakurikuler"
  | "musyrif"
  | "wali";

export type StatusKehadiran = "hadir" | "sakit" | "izin" | "alpa" | "telat";
export type SesiKehadiran = "hifzh" | "diniyyah" | "ekstrakurikuler";

export const STATUS_KEHADIRAN: StatusKehadiran[] = [
  "hadir",
  "sakit",
  "izin",
  "alpa",
  "telat",
];

export const LABEL_STATUS: Record<StatusKehadiran, string> = {
  hadir: "Hadir",
  sakit: "Sakit",
  izin: "Izin",
  alpa: "Alpa",
  telat: "Telat",
};

/** Singkatan satu huruf untuk tombol cepat H/S/I/A/T. */
export const SINGKATAN_STATUS: Record<StatusKehadiran, string> = {
  hadir: "H",
  sakit: "S",
  izin: "I",
  alpa: "A",
  telat: "T",
};

export const LABEL_SESI: Record<SesiKehadiran, string> = {
  hifzh: "Hifzh",
  diniyyah: "Diniyyah",
  ekstrakurikuler: "Ekstrakurikuler",
};

export interface JadwalSesi {
  id: string;
  jenis: SesiKehadiran;
  jamLabel: string;
  /** Mapel/pelajaran slot ini (mis. Nahwu, Bahasa Arab); boleh kosong. */
  mapel: string | null;
  /** Kelas pemilik slot; null = berlaku semua kelas (slot lama/umum). */
  kelasId: string | null;
  kelasTingkat: number | null;
  kelasNama: string | null;
  /** Slot nonaktif tidak tampil di pilihan kehadiran. */
  aktif: boolean;
}

/** Masukan tambah/ubah slot jadwal (kelola slot khusus admin). */
export interface JadwalSesiBaru {
  jenis: SesiKehadiran;
  jamLabel: string;
  mapel: string | null;
  /** Kelas pemilik slot; null = semua kelas. */
  kelasId: string | null;
}

export interface BarisKehadiran {
  id: string;
  santriId: string;
  /** Format ISO: YYYY-MM-DD */
  tanggal: string;
  sesiJenis: SesiKehadiran;
  jadwalId: string | null;
  jamLabel: string;
  status: StatusKehadiran;
  /** Mata pelajaran (diniyyah) / kegiatan (ekstrakurikuler) pertemuan
      ini, dipilih pengajar per pertemuan; null untuk hifzh/data lama. */
  mapel: string | null;
  /** Topik pertemuan ini, diisi pengajar per pertemuan; null bila kosong/data lama. */
  topik: string | null;
  /** Ringkasan materi pertemuan ini; null bila kosong/data lama. */
  ringkasanMateri: string | null;
  pengisiNama: string | null;
}

export interface LogRevisi {
  id: string;
  kehadiranId: string;
  statusLama: StatusKehadiran;
  statusBaru: StatusKehadiran;
  alasan: string;
  diubahOlehNama: string | null;
  waktu: string;
}

export interface ProfilSaya {
  id: string;
  nama: string;
  /** Peran utama dari kolom `profiles.peran`. */
  peran: PeranDb;
  /** Peran utama + peran tambahan, unik, urutan dipertahankan. */
  semuaPeran: PeranDb[];
}

const SEMUA_PERAN_DB: PeranDb[] = [
  "admin",
  "pengajar_hifzh",
  "pengajar_diniyyah",
  "pengajar_ekstrakurikuler",
  "musyrif",
  "wali",
];

/* ------------------------------------------------------------------ */
/* Profil pengguna yang sedang masuk                                    */
/* ------------------------------------------------------------------ */

/**
 * Profil pengguna saat ini.
 * MODE CONTOH: mengembalikan admin contoh ("Admin Contoh") agar bagian
 * revisi khusus admin di halaman kehadiran bisa dirender & diuji.
 * MODE SUPABASE: login asli Supabase Auth sudah tersambung — peran
 * dibaca dari tabel profiles berdasarkan auth.uid(), dan RLS di
 * database menolak revisi dari non-admin.
 */
export async function ambilProfilSaya(): Promise<HasilSantri<ProfilSaya>> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: profil admin fiksi. Penanda uji peran rangkap yang
    // sama dengan lib/sesi.ts (santri.contohProfilRangkap) dihormati
    // agar halaman Kehadiran bisa diuji sebagai pengajar rangkap /
    // satu peran; hanya dibaca tanpa env Supabase, inert di produksi.
    try {
      const contohRangkap = localStorage.getItem(
        "santri.contohProfilRangkap",
      );
      if (
        contohRangkap === "idris" ||
        contohRangkap === "rangkap" ||
        contohRangkap === "satu"
      ) {
        const semuaPeran: PeranDb[] =
          contohRangkap === "idris"
            ? ["pengajar_hifzh", "pengajar_diniyyah", "musyrif"]
            : contohRangkap === "rangkap"
              ? ["pengajar_hifzh", "pengajar_diniyyah"]
              : ["pengajar_diniyyah"];
        return {
          data: {
            id: `contoh-${contohRangkap}`,
            nama:
              contohRangkap === "idris" ? "Idris (contoh)" : "Ustadz Contoh",
            peran: semuaPeran[0],
            semuaPeran,
          },
          sumberContoh: true,
        };
      }
    } catch {
      // abaikan — kembali ke profil admin contoh
    }
    return {
      data: {
        id: "profil-contoh-admin",
        nama: "Admin Contoh",
        peran: "admin",
        semuaPeran: ["admin"],
      },
      sumberContoh: true,
    };
  }
  const supabase = buatKlienBrowser();
  const {
    data: { user },
    error: galatSesi,
  } = await supabase.auth.getUser();
  if (galatSesi || !user) {
    throw new Error("Belum ada sesi login yang aktif.");
  }
  // Peran tambahan ikut dibaca agar pengajar rangkap melihat sesi
  // semua perannya (pola sama dengan ambilProfilLogin di lib/sesi.ts).
  let { data, error } = await supabase
    .from("profiles")
    .select("id, nama, peran, peran_tambahan")
    .eq("id", user.id)
    .single();
  if (
    error &&
    (error.code === "42703" ||
      error.code === "PGRST204" ||
      /peran_tambahan/.test(error.message))
  ) {
    // Migrasi kolom peran_tambahan belum diterapkan: ulangi query
    // lama agar halaman tetap aman (peran tambahan kosong).
    ({ data, error } = await supabase
      .from("profiles")
      .select("id, nama, peran")
      .eq("id", user.id)
      .single());
  }
  if (error) {
    throw new Error(`Gagal membaca profil pengguna: ${error.message}`);
  }
  const baris = data as {
    id: string;
    nama: string;
    peran: PeranDb;
    peran_tambahan?: PeranDb[] | null;
  };
  const semuaPeran: PeranDb[] = [
    ...new Set<PeranDb>([
      baris.peran,
      ...(baris.peran_tambahan ?? []).filter((peran) =>
        SEMUA_PERAN_DB.includes(peran),
      ),
    ]),
  ];
  return {
    data: { id: baris.id, nama: baris.nama, peran: baris.peran, semuaPeran },
    sumberContoh: false,
  };
}

/* ------------------------------------------------------------------ */
/* Jadwal sesi                                                          */
/* ------------------------------------------------------------------ */

/** Slot jadwal AKTIF untuk satu jenis sesi (pilihan kehadiran).
 *  Kehadiran dicatat per slot/pelajaran: guru berbeda per pelajaran
 *  mengisi slotnya masing-masing; saringan kelas penautan
 *  pengajar-kelas tetap berlaku di halaman kehadiran. */
export async function ambilJadwalSesi(
  jenis: SesiKehadiran,
): Promise<HasilSantri<JadwalSesi[]>> {
  const semua = await ambilSemuaJadwalSesi();
  return {
    data: semua.data.filter((j) => j.jenis === jenis && j.aktif),
    sumberContoh: semua.sumberContoh,
  };
}

/** Semua slot jadwal (termasuk nonaktif) — untuk kelola slot admin. */
export async function ambilSemuaJadwalSesi(): Promise<
  HasilSantri<JadwalSesi[]>
> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: jadwal fiksi dari src/lib/contoh/ (dapat diubah
    // lewat kelola slot; tersimpan di memori selama halaman hidup).
    return {
      data: JADWAL_CONTOH.filter(
        (j): j is typeof j & { jenis: SesiKehadiran } =>
          j.jenis === "hifzh" ||
          j.jenis === "diniyyah" ||
          j.jenis === "ekstrakurikuler",
      ).map((j) => {
        const kelas = KELAS_CONTOH.find((k) => k.id === j.kelasId);
        return {
          id: j.id,
          jenis: j.jenis,
          jamLabel: j.jamLabel,
          mapel: j.mapel,
          kelasId: j.kelasId,
          kelasTingkat: kelas?.tingkat ?? null,
          kelasNama: kelas?.nama ?? null,
          aktif: j.aktif,
        };
      }),
      sumberContoh: true,
    };
  }
  const supabase = buatKlienBrowser();
  let hasil: { data: unknown; error: { message: string; code?: string } | null } =
    await supabase
      .from("jadwal_sesi")
      .select("id, jenis, jam_label, mapel, aktif, kelas_id, kelas:kelas_id ( tingkat, nama )")
      .in("jenis", ["hifzh", "diniyyah", "ekstrakurikuler"])
      .order("jenis", { ascending: true })
      .order("jam_label", { ascending: true });
  if (hasil.error && kolomBelumAda(hasil.error, "kelas_id")) {
    // Migrasi kolom kelas_id belum diterapkan: semua slot semua kelas.
    hasil = await supabase
      .from("jadwal_sesi")
      .select("id, jenis, jam_label, mapel, aktif")
      .in("jenis", ["hifzh", "diniyyah", "ekstrakurikuler"])
      .order("jenis", { ascending: true })
      .order("jam_label", { ascending: true });
  }
  if (hasil.error && kolomBelumAda(hasil.error, "aktif")) {
    // Migrasi kolom aktif belum diterapkan: semua slot dianggap aktif.
    hasil = await supabase
      .from("jadwal_sesi")
      .select("id, jenis, jam_label, mapel, kelas_id, kelas:kelas_id ( tingkat, nama )")
      .in("jenis", ["hifzh", "diniyyah", "ekstrakurikuler"])
      .order("jenis", { ascending: true })
      .order("jam_label", { ascending: true });
  }
  if (hasil.error && kolomBelumAda(hasil.error, "kelas_id")) {
    hasil = await supabase
      .from("jadwal_sesi")
      .select("id, jenis, jam_label, mapel")
      .in("jenis", ["hifzh", "diniyyah", "ekstrakurikuler"])
      .order("jenis", { ascending: true })
      .order("jam_label", { ascending: true });
  }
  if (hasil.error) {
    throw new Error(`Gagal membaca jadwal sesi: ${hasil.error.message}`);
  }
  const baris = (hasil.data ?? []) as {
    id: string;
    jenis: SesiKehadiran;
    jam_label: string;
    mapel: string | null;
    aktif?: boolean | null;
    kelas_id?: string | null;
    kelas?: { tingkat: number; nama: string } | null;
  }[];
  return {
    data: baris.map((j) => ({
      id: j.id,
      jenis: j.jenis,
      jamLabel: j.jam_label,
      mapel: j.mapel,
      kelasId: j.kelas_id ?? null,
      kelasTingkat: j.kelas?.tingkat ?? null,
      kelasNama: j.kelas?.nama ?? null,
      aktif: j.aktif !== false,
    })),
    sumberContoh: false,
  };
}

/* ------------------------------------------------------------------ */
/* Kelola slot jadwal — KHUSUS ADMIN (policy jadwal_tulis_admin)       */
/* ------------------------------------------------------------------ */

function bersihkanSlot(masukan: JadwalSesiBaru): JadwalSesiBaru {
  const jamLabel = masukan.jamLabel.trim();
  if (!jamLabel) throw new Error("Jam slot wajib diisi, mis. 07.00-08.00 atau Ba'da Subuh.");
  return {
    jenis: masukan.jenis,
    jamLabel,
    mapel: masukan.mapel?.trim() ? masukan.mapel.trim() : null,
    kelasId: masukan.kelasId || null,
  };
}

/** Tambah slot jadwal baru (admin). Mode contoh: gudang memori. */
export async function tambahJadwalSesi(
  masukan: JadwalSesiBaru,
): Promise<HasilSantri<JadwalSesi>> {
  const bersih = bersihkanSlot(masukan);
  if (!supabaseTerhubung()) {
    const slot = {
      id: `contoh-jadwal-${Date.now()}`,
      ...bersih,
      aktif: true,
    };
    JADWAL_CONTOH.push(slot);
    const kelas = KELAS_CONTOH.find((k) => k.id === bersih.kelasId);
    return {
      data: {
        ...slot,
        kelasTingkat: kelas?.tingkat ?? null,
        kelasNama: kelas?.nama ?? null,
      },
      sumberContoh: true,
    };
  }
  const supabase = buatKlienBrowser();
  // hari: slot berlaku tiap hari (kehadiran tidak menyaring hari);
  // kolom lama hari diisi 1 agar batasan NOT NULL terpenuhi selama
  // migrasi nilai bawaan hari belum diterapkan.
  const { data, error } = await supabase
    .from("jadwal_sesi")
    .insert({
      jenis: bersih.jenis,
      hari: 1,
      jam_label: bersih.jamLabel,
      mapel: bersih.mapel,
      // Hanya dikirim bila kelas dipilih, agar slot semua kelas tetap
      // bisa dibuat sebelum migrasi kolom kelas_id diterapkan.
      ...(bersih.kelasId ? { kelas_id: bersih.kelasId } : {}),
      aktif: true,
    })
    .select("id, jenis, jam_label, mapel, aktif, kelas_id, kelas:kelas_id ( tingkat, nama )")
    .single();
  if (error) throw new Error(`Gagal menambah slot: ${error.message}`);
  const j = data as unknown as {
    id: string; jenis: SesiKehadiran; jam_label: string;
    mapel: string | null; aktif: boolean; kelas_id: string | null;
    kelas: { tingkat: number; nama: string } | null;
  };
  return {
    data: { id: j.id, jenis: j.jenis, jamLabel: j.jam_label, mapel: j.mapel, kelasId: j.kelas_id, kelasTingkat: j.kelas?.tingkat ?? null, kelasNama: j.kelas?.nama ?? null, aktif: j.aktif },
    sumberContoh: false,
  };
}

/** Ubah jenis/jam/mapel satu slot (admin). */
export async function ubahJadwalSesi(
  id: string,
  masukan: JadwalSesiBaru,
): Promise<HasilSantri<JadwalSesi>> {
  const bersih = bersihkanSlot(masukan);
  if (!supabaseTerhubung()) {
    const slot = JADWAL_CONTOH.find((j) => j.id === id);
    if (!slot) throw new Error("Slot tidak ditemukan.");
    if ((slot.jenis !== bersih.jenis || slot.kelasId !== bersih.kelasId) &&
      semuaKehadiranContoh().some(b => b.jadwalId === id)) {
      throw new Error("Slot sudah memiliki riwayat kehadiran. Nonaktifkan slot lama dan buat slot baru bila perlu.");
    }
    Object.assign(slot, bersih);
    const kelas = KELAS_CONTOH.find((k) => k.id === slot.kelasId);
    return {
      data: { id: slot.id, jenis: bersih.jenis, jamLabel: slot.jamLabel, mapel: slot.mapel, kelasId: slot.kelasId, kelasTingkat: kelas?.tingkat ?? null, kelasNama: kelas?.nama ?? null, aktif: slot.aktif },
      sumberContoh: true,
    };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("jadwal_sesi")
    .update({ jenis: bersih.jenis, jam_label: bersih.jamLabel, mapel: bersih.mapel, kelas_id: bersih.kelasId })
    .eq("id", id)
    .select("id, jenis, jam_label, mapel, aktif, kelas_id, kelas:kelas_id ( tingkat, nama )")
    .single();
  if (error) throw new Error(`Gagal mengubah slot: ${error.message}`);
  const j = data as unknown as {
    id: string; jenis: SesiKehadiran; jam_label: string;
    mapel: string | null; aktif: boolean; kelas_id: string | null;
    kelas: { tingkat: number; nama: string } | null;
  };
  return {
    data: { id: j.id, jenis: j.jenis, jamLabel: j.jam_label, mapel: j.mapel, kelasId: j.kelas_id, kelasTingkat: j.kelas?.tingkat ?? null, kelasNama: j.kelas?.nama ?? null, aktif: j.aktif },
    sumberContoh: false,
  };
}

/** Aktifkan/nonaktifkan slot (admin). Nonaktif = hilang dari pilihan
 *  kehadiran; baris kehadiran lama tetap utuh. */
export async function aturAktifJadwalSesi(
  id: string,
  aktif: boolean,
): Promise<HasilSantri<{ id: string; aktif: boolean }>> {
  if (!supabaseTerhubung()) {
    const slot = JADWAL_CONTOH.find((j) => j.id === id);
    if (!slot) throw new Error("Slot tidak ditemukan.");
    slot.aktif = aktif;
    return { data: { id, aktif }, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("jadwal_sesi")
    .update({ aktif })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(`Gagal mengubah status slot: ${error.message}`);
  if (!data || data.length === 0)
    throw new Error("Slot tidak ditemukan, atau Anda bukan admin.");
  return { data: { id, aktif }, sumberContoh: false };
}

/** Hapus slot yang belum pernah dipakai. Slot historis dinonaktifkan. */
export async function hapusJadwalSesi(
  id: string,
): Promise<HasilSantri<{ id: string }>> {
  if (!supabaseTerhubung()) {
    const i = JADWAL_CONTOH.findIndex((j) => j.id === id);
    if (i < 0) throw new Error("Slot tidak ditemukan.");
    if (semuaKehadiranContoh().some(b => b.jadwalId === id))
      throw new Error("Slot sudah memiliki riwayat kehadiran. Nonaktifkan slot lama dan buat slot baru bila perlu.");
    JADWAL_CONTOH.splice(i, 1);
    return { data: { id }, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("jadwal_sesi")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw new Error(`Gagal menghapus slot: ${error.message}`);
  if (!data || data.length === 0)
    throw new Error("Slot tidak ditemukan, atau Anda bukan admin.");
  return { data: { id }, sumberContoh: false };
}

/* ------------------------------------------------------------------ */
/* Membaca kehadiran                                                    */
/* ------------------------------------------------------------------ */

function contohKeBaris(k: KehadiranContoh): BarisKehadiran {
  return {
    id: k.id,
    santriId: k.santriId,
    tanggal: k.tanggal,
    sesiJenis: k.sesiJenis,
    jadwalId: k.jadwalId,
    jamLabel: k.jamLabel,
    status: k.status,
    mapel: k.mapel ?? null,
    topik: k.topik ?? null,
    ringkasanMateri: k.ringkasanMateri ?? null,
    pengisiNama: k.pengisiNama,
  };
}

interface BarisKehadiranDb {
  id: string;
  santri_id: string;
  tanggal: string;
  sesi_jenis: SesiKehadiran;
  jadwal_id: string | null;
  status: StatusKehadiran;
  mapel?: string | null;
  topik?: string | null;
  ringkasan_materi?: string | null;
  jadwal: { jam_label: string } | null;
  pengisi: { nama: string } | null;
}

const PILIHAN_KEHADIRAN =
  "id, santri_id, tanggal, sesi_jenis, jadwal_id, status, mapel, topik, ringkasan_materi, jadwal:jadwal_id ( jam_label ), pengisi:pengisi_id ( nama )";
/** Pilihan tanpa kolom topik/ringkasan — cadangan bila migrasi kolom
    topik kehadiran belum diterapkan (pola kolom mapel). */
const PILIHAN_KEHADIRAN_TANPA_TOPIK =
  "id, santri_id, tanggal, sesi_jenis, jadwal_id, status, mapel, jadwal:jadwal_id ( jam_label ), pengisi:pengisi_id ( nama )";
/** Pilihan lama tanpa kolom mapel — cadangan bila migrasi kolom
    mapel kehadiran belum diterapkan (pola peran_tambahan). */
const PILIHAN_KEHADIRAN_LAMA =
  "id, santri_id, tanggal, sesi_jenis, jadwal_id, status, jadwal:jadwal_id ( jam_label ), pengisi:pengisi_id ( nama )";

function kolomBelumAda(error: { code?: string; message: string }, kolom: string): boolean {
  return (error.code === "42703" || error.code === "PGRST204") &&
    error.message.toLowerCase().includes(kolom.toLowerCase());
}

function kolomMapelBelumAda(error: { code?: string; message: string }): boolean {
  return kolomBelumAda(error, "mapel");
}

function kolomTopikBelumAda(error: { code?: string; message: string }): boolean {
  return kolomBelumAda(error, "topik") || kolomBelumAda(error, "ringkasan_materi");
}

function barisDbKeBaris(b: BarisKehadiranDb): BarisKehadiran {
  return {
    id: b.id,
    santriId: b.santri_id,
    tanggal: b.tanggal,
    sesiJenis: b.sesi_jenis,
    jadwalId: b.jadwal_id,
    jamLabel: b.jadwal?.jam_label ?? "-",
    status: b.status,
    mapel: b.mapel ?? null,
    topik: b.topik ?? null,
    ringkasanMateri: b.ringkasan_materi ?? null,
    pengisiNama: b.pengisi?.nama ?? null,
  };
}

/**
 * Daftar kehadiran untuk satu tanggal + sesi (+ slot jadwal bila dipilih).
 * Dipakai halaman kehadiran untuk mengisi awal formulir cepat.
 */
export async function ambilKehadiran(
  tanggal: string,
  sesiJenis: SesiKehadiran,
  jadwalId?: string | null,
): Promise<HasilSantri<BarisKehadiran[]>> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: saring gudang contoh di memori.
    const data = semuaKehadiranContoh()
      .filter(
        (k) =>
          k.tanggal === tanggal &&
          k.sesiJenis === sesiJenis &&
          (jadwalId === undefined || k.jadwalId === jadwalId),
      )
      .map(contohKeBaris);
    return { data, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const buatKueri = (pilihan: string) => {
    let kueri = supabase
      .from("kehadiran")
      .select(pilihan)
      .eq("tanggal", tanggal)
      .eq("sesi_jenis", sesiJenis);
    if (jadwalId === null) kueri = kueri.is("jadwal_id", null);
    else if (jadwalId !== undefined) kueri = kueri.eq("jadwal_id", jadwalId);
    return kueri.order("santri_id", { ascending: true });
  };
  let { data, error } = await buatKueri(PILIHAN_KEHADIRAN);
  if (error && kolomTopikBelumAda(error)) {
    ({ data, error } = await buatKueri(PILIHAN_KEHADIRAN_TANPA_TOPIK));
  }
  if (error && kolomMapelBelumAda(error)) {
    ({ data, error } = await buatKueri(PILIHAN_KEHADIRAN_LAMA));
  }
  if (error) {
    throw new Error(`Gagal membaca kehadiran: ${error.message}`);
  }
  return {
    data: (data as unknown as BarisKehadiranDb[]).map(barisDbKeBaris),
    sumberContoh: false,
  };
}

/** Riwayat kehadiran satu santri, terbaru dulu (untuk tab Kehadiran di detail santri). */
export async function ambilRiwayatKehadiranSantri(
  santriId: string,
  lengkap = false,
): Promise<HasilSantri<BarisKehadiran[]>> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: riwayat fiksi santri tsb dari gudang contoh.
    const data = semuaKehadiranContoh()
      .filter((k) => k.santriId === santriId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      .map(contohKeBaris);
    return { data, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const buat = (pilihan: string) => () => supabase
    .from("kehadiran")
    .select(pilihan, {count:"exact"})
    .eq("santri_id", santriId)
    .in("sesi_jenis", ["hifzh", "diniyyah", "ekstrakurikuler"])
    .order("tanggal", { ascending: false }).order("id");
  let baris:BarisKehadiranDb[];
  try {
    if (lengkap) baris=await semuaBaris<BarisKehadiranDb>(buat(PILIHAN_KEHADIRAN));
    else {const {data,error}=await buat(PILIHAN_KEHADIRAN)().limit(60);if(error)throw error;baris=(data??[]) as unknown as BarisKehadiranDb[];}
  } catch (e) {
    const galat = e as { code?: string; message?: string };
    if (!galat.message) throw e;
    const pilihanCadangan = kolomTopikBelumAda({code: galat.code, message: galat.message})
      ? PILIHAN_KEHADIRAN_TANPA_TOPIK
      : kolomMapelBelumAda({code: galat.code, message: galat.message})
        ? PILIHAN_KEHADIRAN_LAMA
        : null;
    if (!pilihanCadangan) throw e;
    try {
      if (lengkap) baris=await semuaBaris<BarisKehadiranDb>(buat(pilihanCadangan));
      else {const {data,error}=await buat(pilihanCadangan)().limit(60);if(error)throw error;baris=(data??[]) as unknown as BarisKehadiranDb[];}
    } catch (e2) {
      const galat2 = e2 as { code?: string; message?: string };
      if (!galat2.message || pilihanCadangan !== PILIHAN_KEHADIRAN_TANPA_TOPIK ||
          !kolomMapelBelumAda({code: galat2.code, message: galat2.message})) throw e2;
      if (lengkap) baris=await semuaBaris<BarisKehadiranDb>(buat(PILIHAN_KEHADIRAN_LAMA));
      else {const {data,error}=await buat(PILIHAN_KEHADIRAN_LAMA)().limit(60);if(error)throw new Error(error.message, { cause: e2 });baris=(data??[]) as unknown as BarisKehadiranDb[];}
    }
  }
  return {
    data: baris.map(barisDbKeBaris),
    sumberContoh: false,
  };
}

/** Log revisi untuk baris-baris kehadiran milik satu santri. */
export async function ambilLogRevisiSantri(
  santriId: string,
): Promise<HasilSantri<LogRevisi[]>> {
  const riwayat = await ambilRiwayatKehadiranSantri(santriId);
  if (riwayat.sumberContoh) {
    // MODE CONTOH: saring log fiksi berdasarkan baris riwayat santri ini.
    const idBaris = new Set(riwayat.data.map((b) => b.id));
    const data: LogRevisi[] = semuaLogRevisiContoh()
      .filter((l) => idBaris.has(l.kehadiranId))
      .map((l) => ({
        id: l.id,
        kehadiranId: l.kehadiranId,
        statusLama: l.statusLama,
        statusBaru: l.statusBaru,
        alasan: l.alasan,
        diubahOlehNama: l.diubahOlehNama,
        waktu: l.waktu,
      }));
    return { data, sumberContoh: true };
  }
  if (riwayat.data.length === 0) return { data: [], sumberContoh: false };
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("kehadiran_log_revisi")
    .select(
      "id, kehadiran_id, status_lama, status_baru, alasan, waktu, pengubah:diubah_oleh ( nama )",
    )
    .in(
      "kehadiran_id",
      riwayat.data.map((b) => b.id),
    )
    .order("waktu", { ascending: false });
  if (error) {
    throw new Error(`Gagal membaca log revisi: ${error.message}`);
  }
  const barisDb = data as unknown as {
    id: string;
    kehadiran_id: string;
    status_lama: StatusKehadiran;
    status_baru: StatusKehadiran;
    alasan: string;
    waktu: string;
    pengubah: { nama: string } | null;
  }[];
  return {
    data: barisDb.map((l) => ({
      id: l.id,
      kehadiranId: l.kehadiran_id,
      statusLama: l.status_lama,
      statusBaru: l.status_baru,
      alasan: l.alasan,
      diubahOlehNama: l.pengubah?.nama ?? null,
      waktu: l.waktu,
    })),
    sumberContoh: false,
  };
}

/* ------------------------------------------------------------------ */
/* Menyimpan kehadiran massal                                           */
/* ------------------------------------------------------------------ */

export interface EntriKehadiranBaru {
  santriId: string;
  status: StatusKehadiran;
}

export interface PermintaanSimpanKehadiran {
  tanggal: string;
  sesiJenis: SesiKehadiran;
  jadwalId: string | null;
  /** Mata pelajaran/kegiatan pertemuan ini; kosong untuk hifzh. */
  mapel?: string | null;
  /** Topik pertemuan ini; boleh kosong. */
  topik?: string | null;
  /** Ringkasan materi pertemuan ini; boleh kosong. */
  ringkasanMateri?: string | null;
  entri: EntriKehadiranBaru[];
}

/**
 * Simpan kehadiran satu sesi untuk banyak santri sekaligus.
 * Di database memakai INSERT ON CONFLICT DO NOTHING pada kunci unik
 * (santri, tanggal, sesi, jadwal); status yang sudah tercatat tidak ditimpa; pengisi selalu pengguna yang sedang login (dijaga juga oleh
 * RLS: pengisi_id harus = auth.uid()).
 */
export async function simpanKehadiranMassal(
  permintaan: PermintaanSimpanKehadiran,
): Promise<HasilSantri<{ tersimpan: number; dilewatiAnakSendiri: number; sudahTersimpan: number }>> {
  if (!tanggalKehadiranValid(permintaan.tanggal)) throw new Error("Tanggal kehadiran tidak valid.");
  if (new Set(permintaan.entri.map(e => e.santriId)).size !== permintaan.entri.length) {
    throw new Error("Satu santri tidak boleh dicatat dua kali dalam pertemuan yang sama.");
  }
  if (permintaan.entri.length === 0) {
    throw new Error("Belum ada santri yang diberi status kehadiran.");
  }
  // Anak sendiri dilewati (diisi pengajar lain); santri lain tetap
  // tersimpan agar satu kelas tidak gagal seluruhnya.
  const { entri: entriBersih, dilewatiAnakSendiri } =
    await pisahkanAnakSendiri(permintaan.entri);
  if (entriBersih.length === 0) throw new Error(PESAN_ANAK_SENDIRI);
  permintaan = { ...permintaan, entri: entriBersih };
  const profil = await ambilProfilSaya();

  if (!supabaseTerhubung()) {
    // MODE CONTOH: tulis ke gudang contoh di memori (hilang saat muat ulang).
    const jadwal = JADWAL_CONTOH.find((j) => j.id === permintaan.jadwalId);
    const sudahAda = new Set(semuaKehadiranContoh().filter(b =>
      b.tanggal === permintaan.tanggal && b.sesiJenis === permintaan.sesiJenis && b.jadwalId === permintaan.jadwalId
    ).map(b => b.santriId));
    let tersimpan = 0;
    for (const e of permintaan.entri) {
      if (sudahAda.has(e.santriId)) continue;
      simpanKehadiranContoh({
        id: idKehadiranContohBaru(),
        santriId: e.santriId,
        tanggal: permintaan.tanggal,
        sesiJenis: permintaan.sesiJenis,
        jadwalId: permintaan.jadwalId,
        jamLabel: jadwal?.jamLabel ?? "-",
        status: e.status,
        mapel: permintaan.mapel?.trim() ? permintaan.mapel.trim() : null,
        topik: permintaan.topik?.trim() ? permintaan.topik.trim() : null,
        ringkasanMateri: permintaan.ringkasanMateri?.trim() ? permintaan.ringkasanMateri.trim() : null,
        pengisiNama: profil.data.nama,
      });
      tersimpan++;
    }
    return {
      data: { tersimpan, dilewatiAnakSendiri, sudahTersimpan: permintaan.entri.length - tersimpan },
      sumberContoh: true,
    };
  }

  const supabase = buatKlienBrowser();
  const mapelBersih = permintaan.mapel?.trim() ? permintaan.mapel.trim() : null;
  const topikBersih = permintaan.topik?.trim() ? permintaan.topik.trim() : null;
  const ringkasanBersih = permintaan.ringkasanMateri?.trim() ? permintaan.ringkasanMateri.trim() : null;
  const baris = permintaan.entri.map((e) => ({
    santri_id: e.santriId,
    tanggal: permintaan.tanggal,
    sesi_jenis: permintaan.sesiJenis,
    jadwal_id: permintaan.jadwalId,
    status: e.status,
    mapel: mapelBersih,
    topik: topikBersih,
    ringkasan_materi: ringkasanBersih,
    pengisi_id: profil.data.id,
  }));
  const opsi = { onConflict: "santri_id,tanggal,sesi_jenis,jadwal_id", ignoreDuplicates: true };
  let { data, error } = await supabase.from("kehadiran").upsert(baris, opsi).select("id");
  if (error && kolomTopikBelumAda(error) && !topikBersih && !ringkasanBersih) {
    // Hanya kompatibel bila memang tidak ada topik/ringkasan untuk
    // disimpan. Jangan membuang isian pengguna secara diam-diam.
    const barisTanpaTopik = baris.map(({ topik: _topik, ringkasan_materi: _ringkasan, ...sisa }) => sisa);
    ({ data, error } = await supabase.from("kehadiran").upsert(barisTanpaTopik, opsi).select("id"));
    if (error && kolomMapelBelumAda(error) && !mapelBersih) {
      const barisLama = barisTanpaTopik.map(({ mapel: _mapel, ...sisa }) => sisa);
      ({ data, error } = await supabase.from("kehadiran").upsert(barisLama, opsi).select("id"));
    }
  } else if (error && kolomMapelBelumAda(error) && !mapelBersih && !topikBersih && !ringkasanBersih) {
    // Hanya kompatibel bila memang tidak ada mapel untuk disimpan.
    // Jangan membuang mapel pilihan pengguna secara diam-diam.
    const barisLama = baris.map(({ mapel: _mapel, topik: _topik, ringkasan_materi: _ringkasan, ...sisa }) => sisa);
    ({ data, error } = await supabase.from("kehadiran").upsert(barisLama, opsi).select("id"));
  }
  if (error) {
    throw new Error(`Gagal menyimpan kehadiran: ${error.message}`);
  }
  const tersimpan = data?.length ?? 0;
  return {
    data: { tersimpan, dilewatiAnakSendiri, sudahTersimpan: baris.length - tersimpan },
    sumberContoh: false,
  };
}

/* ------------------------------------------------------------------ */
/* Revisi kehadiran — KHUSUS ADMIN, lewat RPC revisi_kehadiran          */
/* ------------------------------------------------------------------ */

export interface PermintaanRevisi {
  kehadiranId: string;
  statusBaru: StatusKehadiran;
  /** Wajib terisi (ditegakkan juga oleh prosedur di database). */
  alasan: string;
}

/**
 * Ajukan revisi status kehadiran. Memanggil RPC revisi_kehadiran()
 * (security definer, khusus admin, selalu menulis kehadiran_log_revisi).
 * Fungsi ini sengaja TIDAK menyediakan jalan mengubah status lewat
 * update tabel langsung.
 */
export async function ajukanRevisiKehadiran(
  permintaan: PermintaanRevisi,
): Promise<HasilSantri<LogRevisi>> {
  if (!permintaan.alasan.trim()) {
    throw new Error("Alasan revisi wajib diisi.");
  }

  if (!supabaseTerhubung()) {
    // MODE CONTOH: meniru RPC — periksa peran contoh, ubah status, catat log.
    const profil = await ambilProfilSaya();
    if (profil.data.peran !== "admin") {
      throw new Error("Revisi kehadiran hanya boleh dilakukan ADMIN utama.");
    }
    const log = revisiKehadiranContoh(
      permintaan.kehadiranId,
      permintaan.statusBaru,
      permintaan.alasan.trim(),
      profil.data.nama,
    );
    return {
      data: {
        id: log.id,
        kehadiranId: log.kehadiranId,
        statusLama: log.statusLama,
        statusBaru: log.statusBaru,
        alasan: log.alasan,
        diubahOlehNama: log.diubahOlehNama,
        waktu: log.waktu,
      },
      sumberContoh: true,
    };
  }

  const supabase = buatKlienBrowser();
  const { data, error } = await supabase.rpc("revisi_kehadiran", {
    p_kehadiran_id: permintaan.kehadiranId,
    p_status_baru: permintaan.statusBaru,
    p_alasan: permintaan.alasan.trim(),
  });
  if (error) {
    throw new Error(`Revisi kehadiran ditolak: ${error.message}`);
  }
  const log = data as {
    id: string;
    kehadiran_id: string;
    status_lama: StatusKehadiran;
    status_baru: StatusKehadiran;
    alasan: string;
    waktu: string;
  };
  const profil = await ambilProfilSaya();
  return {
    data: {
      id: log.id,
      kehadiranId: log.kehadiran_id,
      statusLama: log.status_lama,
      statusBaru: log.status_baru,
      alasan: log.alasan,
      diubahOlehNama: profil.data.nama,
      waktu: log.waktu,
    },
    sumberContoh: false,
  };
}
