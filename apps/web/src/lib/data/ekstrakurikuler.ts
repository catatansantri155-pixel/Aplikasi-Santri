/**
 * Lapisan data — EKSTRAKURIKULER (meniru pola lib/data/diniyyah.ts).
 *
 * POLA WAJIB (data contoh):
 * - Bila env Supabase BELUM terisi, semua fungsi memakai DATA CONTOH
 *   FIKSI yang didefinisikan di file ini sendiri (disimpan sementara
 *   di memori; hilang saat muat ulang penuh) dan mengembalikan
 *   `sumberContoh: true`.
 * - Bila env terisi, fungsi memakai tabel kontrak migrasi jalur lain:
 *   - `ekstrakurikuler_kegiatan` (id, nama, aktif) — daftar kegiatan
 *     terkelola dari aplikasi (tambahKegiatan),
 *   - `ekstrakurikuler_nilai_harian`
 *     (santri_id, tanggal, kegiatan, nilai, pengisi_id),
 *   - `ekstrakurikuler_ujian`
 *     (santri_id, semester_id, kegiatan, nilai, pengisi_id),
 *   lewat klien Supabase (src/lib/supabase/client.ts); akses tetap
 *   dibatasi RLS di database (peran pengajar_ekstrakurikuler & admin).
 *   Kegiatan pada baris nilai disimpan sebagai TEKS nama kegiatan
 *   (sama seperti mapel pada diniyyah), bukan kunci asing.
 *
 * Bila tabel-tabel itu BELUM ADA di database (migrasi modul ini belum
 * dijalankan), fungsi melempar pesan ramah berbahasa Indonesia —
 * bukan pesan mentah PostgREST — agar halaman dapat menampilkannya
 * apa adanya (lihat pesanGalatRamah di bawah).
 *
 * Halaman TIDAK boleh mengakses tabel / gudang contoh secara
 * langsung; selalu lewat fungsi di file ini.
 */
import { pastikanBukanAnakSendiri } from "@/lib/data/anak-sendiri";
import { semuaBaris } from "@/lib/data/halaman";
import { buatKlienBrowser } from "@/lib/supabase/client";
import { supabaseTerhubung, type HasilSantri } from "@/lib/data/santri";
import {
  ambilSemester,
  formatNilai,
  LABEL_SEMESTER,
  type JenisSemester,
  type SemesterRef,
} from "@/lib/data/diniyyah";

/**
 * Semester memakai daftar yang sama dengan diniyyah (tabel `semester`
 * bersama) — diteruskan dari lib/data/diniyyah.ts agar tidak ada dua
 * sumber kebenaran.
 */
export { ambilSemester, formatNilai, LABEL_SEMESTER };
export type { JenisSemester, SemesterRef };

/* ------------------------------------------------------------------ */
/* Konstanta kegiatan contoh                                            */
/* ------------------------------------------------------------------ */

/**
 * Kegiatan awal contoh: benih daftar kegiatan mode contoh sekaligus
 * cadangan tampilan bila daftar terkelola belum termuat/kosong.
 * Daftar yang berlaku sehari-hari adalah isi tabel
 * `ekstrakurikuler_kegiatan` yang dikelola dari aplikasi.
 */
export const KEGIATAN_EKSTRAKURIKULER_CONTOH: string[] = [
  "Komputer",
  "Bela Diri",
  "Bahasa Inggris",
  "Kaligrafi",
  "Futsal",
];

/** Nama pengisi pada mode contoh (fiktif). */
export const NAMA_PENGISI_CONTOH = "Ustadz Pembina Ekstrakurikuler (contoh)";

/* ------------------------------------------------------------------ */
/* Tipe data                                                            */
/* ------------------------------------------------------------------ */

/** Satu kegiatan ekstrakurikuler terkelola. */
export interface KegiatanEkstrakurikuler {
  id: string;
  nama: string;
  aktif: boolean;
}

export interface NilaiHarianEkstrakurikuler {
  /**
   * Kunci baris untuk React/daftar: gabungan santri+tanggal+kegiatan
   * (kontrak tabel nilai tidak menjanjikan kolom id tersendiri).
   */
  id: string;
  santriId: string;
  /** Format ISO: YYYY-MM-DD */
  tanggal: string;
  kegiatan: string;
  nilai: number;
  /** Id akun pengisi. */
  pengisiId: string | null;
  pengisiNama: string | null;
}

export interface NilaiUjianEkstrakurikuler {
  /** Kunci baris: gabungan santri+semester+kegiatan (lihat di atas). */
  id: string;
  santriId: string;
  semesterId: string;
  jenisSemester: JenisSemester;
  semesterNama: string;
  kegiatan: string;
  nilai: number;
  /** Id akun pengisi. */
  pengisiId: string | null;
  pengisiNama: string | null;
}

/* ------------------------------------------------------------------ */
/* Pesan ramah bila tabel belum ada                                     */
/* ------------------------------------------------------------------ */

/**
 * True bila galat PostgREST/Postgres menandakan tabel modul ini
 * belum ada (migrasi belum dijalankan): kode 42P01 (undefined_table),
 * PGRST205 (tabel tidak ada di schema cache), atau pesan sejenis.
 */
function apakahTabelBelumAda(galat: {
  code?: string;
  message: string;
}): boolean {
  if (galat.code === "42P01" || galat.code === "PGRST205") return true;
  return /ekstrakurikuler_(kegiatan|nilai_harian|ujian)/.test(galat.message) &&
    /does not exist|schema cache|not found|could not find/i.test(
      galat.message,
    );
}

/** Ubah galat database menjadi pesan yang layak tampil ke pengguna. */
function pesanGalatRamah(
  galat: { code?: string; message: string },
  konteks: string,
): string {
  if (apakahTabelBelumAda(galat)) {
    return (
      "Tabel ekstrakurikuler belum tersedia di database — migrasi modul " +
      "Ekstrakurikuler belum dijalankan. Hubungi Admin Utama; untuk " +
      "sementara data ekstrakurikuler belum dapat dibaca/disimpan."
    );
  }
  return `${konteks}: ${galat.message}`;
}

/** Sama seperti pesanGalatRamah, untuk galat yang sudah jadi Error. */
function pesanDariError(e: unknown, konteks: string): string {
  const pesan = e instanceof Error ? e.message : String(e);
  return pesanGalatRamah({ message: pesan }, konteks);
}

/* ------------------------------------------------------------------ */
/* DATA CONTOH FIKSI (hanya mode contoh; id santri mengikuti            */
/* src/lib/contoh/santri-contoh.ts agar konsisten antar modul)          */
/* ------------------------------------------------------------------ */

let penomoranContoh = 100;
function idContohBaru(awalan: string): string {
  penomoranContoh += 1;
  return `contoh-ekstrakurikuler-${awalan}-${penomoranContoh}`;
}

const gudangKegiatanContoh: KegiatanEkstrakurikuler[] =
  KEGIATAN_EKSTRAKURIKULER_CONTOH.map((nama, i) => ({
    id: `contoh-ekstrakurikuler-kegiatan-${i + 1}`,
    nama,
    aktif: true,
  }));

function kunciHarian(santriId: string, tanggal: string, kegiatan: string) {
  return `${santriId}|${tanggal}|${kegiatan}`;
}

function kunciUjian(santriId: string, semesterId: string, kegiatan: string) {
  return `${santriId}|${semesterId}|${kegiatan}`;
}

const gudangHarianContoh: NilaiHarianEkstrakurikuler[] = [
  { id: kunciHarian("d0000000-0000-4000-8000-000000000001", "2026-10-26", "Komputer"), santriId: "d0000000-0000-4000-8000-000000000001", tanggal: "2026-10-26", kegiatan: "Komputer", nilai: 85, pengisiNama: NAMA_PENGISI_CONTOH, pengisiId: null },
  { id: kunciHarian("d0000000-0000-4000-8000-000000000001", "2026-10-28", "Komputer"), santriId: "d0000000-0000-4000-8000-000000000001", tanggal: "2026-10-28", kegiatan: "Komputer", nilai: 88, pengisiNama: NAMA_PENGISI_CONTOH, pengisiId: null },
  { id: kunciHarian("d0000000-0000-4000-8000-000000000001", "2026-10-27", "Futsal"), santriId: "d0000000-0000-4000-8000-000000000001", tanggal: "2026-10-27", kegiatan: "Futsal", nilai: 90, pengisiNama: NAMA_PENGISI_CONTOH, pengisiId: null },
  { id: kunciHarian("d0000000-0000-4000-8000-000000000003", "2026-10-30", "Kaligrafi"), santriId: "d0000000-0000-4000-8000-000000000003", tanggal: "2026-10-30", kegiatan: "Kaligrafi", nilai: 92, pengisiNama: NAMA_PENGISI_CONTOH, pengisiId: null },
  { id: kunciHarian("d0000000-0000-4000-8000-000000000002", "2026-11-01", "Bahasa Inggris"), santriId: "d0000000-0000-4000-8000-000000000002", tanggal: "2026-11-01", kegiatan: "Bahasa Inggris", nilai: 78, pengisiNama: NAMA_PENGISI_CONTOH, pengisiId: null },
];

const gudangUjianContoh: NilaiUjianEkstrakurikuler[] = [
  { id: kunciUjian("d0000000-0000-4000-8000-000000000001", "contoh-semester-gasal", "Komputer"), santriId: "d0000000-0000-4000-8000-000000000001", semesterId: "contoh-semester-gasal", jenisSemester: "gasal", semesterNama: "Semester Gasal (Contoh)", kegiatan: "Komputer", nilai: 86, pengisiNama: NAMA_PENGISI_CONTOH, pengisiId: null },
  { id: kunciUjian("d0000000-0000-4000-8000-000000000003", "contoh-semester-gasal", "Kaligrafi"), santriId: "d0000000-0000-4000-8000-000000000003", semesterId: "contoh-semester-gasal", jenisSemester: "gasal", semesterNama: "Semester Gasal (Contoh)", kegiatan: "Kaligrafi", nilai: 94, pengisiNama: NAMA_PENGISI_CONTOH, pengisiId: null },
];

/* ------------------------------------------------------------------ */
/* Daftar kegiatan terkelola                                            */
/* ------------------------------------------------------------------ */

interface BarisKegiatanDb {
  id: string;
  nama: string;
  aktif: boolean;
}

function barisDbKeKegiatan(b: BarisKegiatanDb): KegiatanEkstrakurikuler {
  return { id: b.id, nama: b.nama, aktif: b.aktif };
}

/** Daftar kegiatan terkelola (semua status), terurut nama. */
export async function ambilDaftarKegiatan(): Promise<
  HasilSantri<KegiatanEkstrakurikuler[]>
> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: dari gudang contoh di memori.
    const data = [...gudangKegiatanContoh].sort((a, b) =>
      a.nama.localeCompare(b.nama, "id"),
    );
    return { data, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("ekstrakurikuler_kegiatan")
    .select("id, nama, aktif")
    .order("nama", { ascending: true });
  if (error) {
    throw new Error(pesanGalatRamah(error, "Gagal membaca daftar kegiatan"));
  }
  return {
    data: (data as BarisKegiatanDb[]).map(barisDbKeKegiatan),
    sumberContoh: false,
  };
}

/** Tambah kegiatan baru (langsung aktif). */
export async function tambahKegiatan(
  namaMentah: string,
): Promise<HasilSantri<KegiatanEkstrakurikuler>> {
  const nama = namaMentah.trim();
  if (!nama) throw new Error("Nama kegiatan wajib diisi.");
  const daftar = (await ambilDaftarKegiatan()).data;
  if (daftar.some((k) => k.nama.toLowerCase() === nama.toLowerCase())) {
    throw new Error(`Kegiatan "${nama}" sudah ada di daftar.`);
  }

  if (!supabaseTerhubung()) {
    // MODE CONTOH: tulis ke gudang contoh di memori.
    const baris: KegiatanEkstrakurikuler = {
      id: idContohBaru("kegiatan"),
      nama,
      aktif: true,
    };
    gudangKegiatanContoh.push(baris);
    return { data: baris, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  const { data, error } = await supabase
    .from("ekstrakurikuler_kegiatan")
    .insert({ nama, aktif: true })
    .select("id, nama, aktif")
    .single();
  if (error) {
    throw new Error(
      error.code === "23505"
        ? `Kegiatan "${nama}" sudah ada di daftar.`
        : pesanGalatRamah(error, "Gagal menambah kegiatan"),
    );
  }
  return { data: barisDbKeKegiatan(data as BarisKegiatanDb), sumberContoh: false };
}

/* ------------------------------------------------------------------ */
/* Membaca nilai                                                        */
/* ------------------------------------------------------------------ */

interface BarisHarianDb {
  santri_id: string;
  tanggal: string;
  kegiatan: string;
  nilai: number | string;
  pengisi_id: string | null;
  pengisi: { nama: string } | null;
}

function barisDbKeHarian(b: BarisHarianDb): NilaiHarianEkstrakurikuler {
  return {
    id: kunciHarian(b.santri_id, b.tanggal, b.kegiatan),
    santriId: b.santri_id,
    tanggal: b.tanggal,
    kegiatan: b.kegiatan,
    nilai: Number(b.nilai),
    pengisiId: b.pengisi_id ?? null,
    pengisiNama: b.pengisi?.nama ?? null,
  };
}

/** Semua nilai harian ekstrakurikuler satu santri, terbaru lebih dulu. */
export async function ambilNilaiHarianSantri(
  santriId: string,
): Promise<HasilSantri<NilaiHarianEkstrakurikuler[]>> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: saring gudang contoh di memori.
    const data = gudangHarianContoh
      .filter((n) => n.santriId === santriId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    return { data, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  try {
    const data = await semuaBaris<BarisHarianDb>(() =>
      supabase
        .from("ekstrakurikuler_nilai_harian")
        .select(
          "santri_id, tanggal, kegiatan, nilai, pengisi_id, pengisi:pengisi_id ( nama )",
          { count: "exact" },
        )
        .eq("santri_id", santriId)
        .order("tanggal", { ascending: false })
        .order("kegiatan"),
    );
    return { data: data.map(barisDbKeHarian), sumberContoh: false };
  } catch (e: unknown) {
    throw new Error(pesanDariError(e, "Gagal membaca nilai harian"), { cause: e });
  }
}

interface BarisUjianDb {
  santri_id: string;
  semester_id: string;
  kegiatan: string;
  nilai: number | string;
  pengisi_id: string | null;
  pengisi: { nama: string } | null;
  semester: { jenis: JenisSemester; nama: string } | null;
}

function barisDbKeUjian(b: BarisUjianDb): NilaiUjianEkstrakurikuler {
  return {
    id: kunciUjian(b.santri_id, b.semester_id, b.kegiatan),
    santriId: b.santri_id,
    semesterId: b.semester_id,
    jenisSemester: b.semester?.jenis ?? "gasal",
    semesterNama: b.semester?.nama ?? "-",
    kegiatan: b.kegiatan,
    nilai: Number(b.nilai),
    pengisiId: b.pengisi_id ?? null,
    pengisiNama: b.pengisi?.nama ?? null,
  };
}

/** Semua nilai ujian ekstrakurikuler satu santri (gasal & genap). */
export async function ambilNilaiUjianSantri(
  santriId: string,
): Promise<HasilSantri<NilaiUjianEkstrakurikuler[]>> {
  if (!supabaseTerhubung()) {
    // MODE CONTOH: saring gudang contoh di memori.
    const data = gudangUjianContoh.filter((u) => u.santriId === santriId);
    return { data, sumberContoh: true };
  }
  const supabase = buatKlienBrowser();
  try {
    const data = await semuaBaris<BarisUjianDb>(() =>
      supabase
        .from("ekstrakurikuler_ujian")
        .select(
          "santri_id, semester_id, kegiatan, nilai, pengisi_id, pengisi:pengisi_id ( nama ), semester:semester_id ( jenis, nama )",
          { count: "exact" },
        )
        .eq("santri_id", santriId)
        .order("kegiatan", { ascending: true })
        .order("semester_id"),
    );
    return { data: data.map(barisDbKeUjian), sumberContoh: false };
  } catch (e: unknown) {
    throw new Error(pesanDariError(e, "Gagal membaca nilai ujian"), { cause: e });
  }
}

/* ------------------------------------------------------------------ */
/* Menyimpan nilai                                                      */
/* ------------------------------------------------------------------ */

function periksaNilai(nilai: number): void {
  if (Number.isNaN(nilai) || nilai < 0 || nilai > 100) {
    throw new Error("Nilai harus berupa angka 0 sampai 100.");
  }
}

async function idPengisiAktif(): Promise<string> {
  const supabase = buatKlienBrowser();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    throw new Error("Belum ada sesi login yang aktif; nilai tidak disimpan.");
  }
  return user.id;
}

export interface NilaiHarianEkstrakurikulerBaru {
  santriId: string;
  /** Format ISO: YYYY-MM-DD */
  tanggal: string;
  kegiatan: string;
  nilai: number;
}

/**
 * Simpan satu nilai harian. Di database memakai upsert pada kunci
 * unik (santri, tanggal, kegiatan) — mengisi ulang tanggal+kegiatan
 * yang sama berarti memperbarui nilainya. Pengisi selalu pengguna
 * yang login.
 */
export async function simpanNilaiHarian(
  masukan: NilaiHarianEkstrakurikulerBaru,
): Promise<HasilSantri<NilaiHarianEkstrakurikuler>> {
  await pastikanBukanAnakSendiri(masukan.santriId);
  const kegiatan = masukan.kegiatan.trim();
  if (!kegiatan) throw new Error("Kegiatan wajib dipilih.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(masukan.tanggal)) {
    throw new Error("Tanggal wajib diisi.");
  }
  periksaNilai(masukan.nilai);

  if (!supabaseTerhubung()) {
    // MODE CONTOH: tulis ke gudang contoh di memori (upsert tanggal+kegiatan).
    const lama = gudangHarianContoh.findIndex(
      (n) =>
        n.santriId === masukan.santriId &&
        n.tanggal === masukan.tanggal &&
        n.kegiatan === kegiatan,
    );
    const baris: NilaiHarianEkstrakurikuler = {
      id: kunciHarian(masukan.santriId, masukan.tanggal, kegiatan),
      santriId: masukan.santriId,
      tanggal: masukan.tanggal,
      kegiatan,
      nilai: masukan.nilai,
      pengisiNama: NAMA_PENGISI_CONTOH,
      pengisiId: null,
    };
    if (lama >= 0) gudangHarianContoh[lama] = baris;
    else gudangHarianContoh.unshift(baris);
    return { data: baris, sumberContoh: true };
  }

  const supabase = buatKlienBrowser();
  const pengisiId = await idPengisiAktif();
  const { data, error } = await supabase
    .from("ekstrakurikuler_nilai_harian")
    .upsert(
      {
        santri_id: masukan.santriId,
        tanggal: masukan.tanggal,
        kegiatan,
        nilai: masukan.nilai,
        pengisi_id: pengisiId,
      },
      { onConflict: "santri_id,tanggal,kegiatan" },
    )
    .select(
      "santri_id, tanggal, kegiatan, nilai, pengisi_id, pengisi:pengisi_id ( nama )",
    )
    .single();
  if (error) {
    throw new Error(pesanGalatRamah(error, "Gagal menyimpan nilai harian"));
  }
  return {
    data: barisDbKeHarian(data as unknown as BarisHarianDb),
    sumberContoh: false,
  };
}

export interface NilaiUjianEkstrakurikulerBaru {
  santriId: string;
  semesterId: string;
  kegiatan: string;
  nilai: number;
}

/**
 * Simpan satu nilai ujian semester (gasal/genap). Upsert pada kunci
 * unik (santri, semester, kegiatan). Pengisi selalu pengguna yang
 * login. Mode Supabase: semesterId wajib menunjuk baris semester
 * yang sudah ada (dibuat admin); bila tidak ada, fungsi melempar
 * pesan jelas dan tidak menyimpan apa pun.
 */
export async function simpanNilaiUjian(
  masukan: NilaiUjianEkstrakurikulerBaru,
): Promise<HasilSantri<NilaiUjianEkstrakurikuler>> {
  await pastikanBukanAnakSendiri(masukan.santriId);
  const kegiatan = masukan.kegiatan.trim();
  if (!kegiatan) throw new Error("Kegiatan wajib dipilih.");
  periksaNilai(masukan.nilai);

  if (!supabaseTerhubung()) {
    // MODE CONTOH: tulis ke gudang contoh di memori (upsert semester+kegiatan).
    const semester = (await ambilSemester()).data.find(
      (s) => s.id === masukan.semesterId,
    );
    if (!semester) throw new Error("Semester contoh tidak ditemukan.");
    const lama = gudangUjianContoh.findIndex(
      (u) =>
        u.santriId === masukan.santriId &&
        u.semesterId === masukan.semesterId &&
        u.kegiatan === kegiatan,
    );
    const baris: NilaiUjianEkstrakurikuler = {
      id: kunciUjian(masukan.santriId, masukan.semesterId, kegiatan),
      santriId: masukan.santriId,
      semesterId: masukan.semesterId,
      jenisSemester: semester.jenis,
      semesterNama: semester.nama,
      kegiatan,
      nilai: masukan.nilai,
      pengisiNama: NAMA_PENGISI_CONTOH,
      pengisiId: null,
    };
    if (lama >= 0) gudangUjianContoh[lama] = baris;
    else gudangUjianContoh.push(baris);
    return { data: baris, sumberContoh: true };
  }

  const supabase = buatKlienBrowser();
  const pengisiId = await idPengisiAktif();
  // Semester wajib baris yang BENAR-BENAR ada di database — jangan
  // mengarang semester di klien (pola yang sama dengan diniyyah).
  const { data: barisSemester, error: galatSemester } = await supabase
    .from("semester")
    .select("id")
    .eq("id", masukan.semesterId)
    .maybeSingle();
  if (galatSemester) {
    throw new Error(`Gagal memeriksa semester: ${galatSemester.message}`);
  }
  if (!barisSemester) {
    throw new Error(
      "Semester belum dibuat admin: belum ada data semester yang bisa dipilih untuk nilai ujian.",
    );
  }
  const { data, error } = await supabase
    .from("ekstrakurikuler_ujian")
    .upsert(
      {
        santri_id: masukan.santriId,
        semester_id: masukan.semesterId,
        kegiatan,
        nilai: masukan.nilai,
        pengisi_id: pengisiId,
      },
      { onConflict: "santri_id,semester_id,kegiatan" },
    )
    .select(
      "santri_id, semester_id, kegiatan, nilai, pengisi_id, pengisi:pengisi_id ( nama ), semester:semester_id ( jenis, nama )",
    )
    .single();
  if (error) {
    throw new Error(pesanGalatRamah(error, "Gagal menyimpan nilai ujian"));
  }
  return {
    data: barisDbKeUjian(data as unknown as BarisUjianDb),
    sumberContoh: false,
  };
}
