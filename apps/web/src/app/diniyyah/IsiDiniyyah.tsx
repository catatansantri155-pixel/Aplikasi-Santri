"use client";
import TombolLaporan from "@/components/TombolLaporan";
import { nilaiHarianLaporan, nilaiUjianLaporan, ringkasanMapelLaporan } from "@/lib/laporan-bagian";

import styles from "../akademik-ui.module.css";
import { Putaran } from "@/components/Muat";

/**
 * Isi Halaman Diniyyah (komponen klien) — Jalur E, Tahap 2; dipecah
 * menjadi tiga tab pada audit Fase 3: Harian · Ujian · Ringkasan.
 * Tab aktif datang dari query URL (?tab=) yang dibaca page.tsx
 * (komponen server) — pola yang sama dengan halaman Laporan.
 * 1) Pilih santri & mapel, lalu isi nilai harian (per tanggal) dan nilai
 *    ujian per semester (gasal/genap).
 * 2) Tabel ringkasan per mapel: rata-rata harian, nilai ujian gasal,
 *    nilai ujian genap, dan rata-rata gabungan.
 *
 * PENANDA KEJUJURAN di halaman ini:
 * - Daftar mapel DIKELOLA DARI APLIKASI (perintah user 21 Nov 2026):
 *   sumbernya tabel diniyyah_mapel lewat ambilDaftarMapel di
 *   lib/data/diniyyah.ts; admin & pengajar diniyyah menambah, mengubah,
 *   menonaktifkan, dan menghapus mapel dari bagian "Kelola mata
 *   pelajaran" di halaman ini. Isi awal daftar adalah contoh umum
 *   madrasah (benih migrasi) yang pondok sesuaikan sendiri mengikuti
 *   jadwal resminya — karena itu mapel tidak lagi dilabeli "contoh".
 * - Rata-rata memakai RUMUS SEMENTARA (rata-rata sederhana), ditandai
 *   jelas di tabel, menunggu rumus resmi dari user.
 * Slot waktu yang pasti dari rancangan: 10.30–11.30, Ba'da Zhuhur,
 * Ba'da Ashr, Ba'da Maghrib (jadwal kegiatan; nilai dicatat per tanggal).
 *
 * Form nilai ujian memilih semester LANGSUNG dari data semester
 * (ambilSemester). Bila database belum punya satu pun baris semester,
 * halaman menampilkan pesan jelas bahwa semester harus dibuat oleh
 * admin terlebih dahulu dan nilai ujian tidak bisa diisi — semester
 * tidak pernah dikarang di klien.
 *
 * Mode pantauan admin (keputusan user 4 Nov 2026): untuk ADMIN,
 * formulir Harian & Ujian disembunyikan — tab Ringkasan tetap tampil
 * beserta pemilih santri & mapel; input awal adalah tugas pengajar
 * diniyyah (bolehInput di src/lib/akses.ts).
 *
 * Koreksi entri (perintah user 4 Nov 2026): di tab Ringkasan, setiap
 * nilai harian & nilai ujian tersimpan punya aksi Ubah & Hapus
 * (hapus berkonsfirmasi) untuk pengisi pemilik entri dan Admin
 * Utama — sesuai policy ubah/hapus di database.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import Link from "next/link";
import { Ikon } from "@/components/Ikon";
import PenandaTahap from "@/components/PenandaTahap";
import KartuGalat from "@/components/KartuGalat";
import { ambilDaftarSantri, type Santri } from "@/lib/data/santri";
import { bolehInput, pesanModePantauan } from "@/lib/akses";
import { ambilProfilLogin } from "@/lib/sesi";
import type { Peran } from "@/lib/peran";
import {
  CATATAN_RUMUS_SEMENTARA,
  LABEL_SEMESTER,
  MAPEL_DINIYYAH_CONTOH,
  SLOT_DINIYYAH,
  ambilDaftarMapel,
  ambilNilaiHarianSantri,
  ambilNilaiUjianSantri,
  ambilSemester,
  formatNilai,
  hapusMapel,
  hapusNilaiHarian,
  hapusNilaiUjian,
  hitungRingkasanMapel,
  simpanNilaiHarian,
  simpanNilaiUjian,
  tambahMapel,
  ubahMapel,
  ubahNilaiHarian,
  ubahNilaiUjian,
  type MapelDiniyyah,
  type NilaiHarian,
  type NilaiUjian,
  type SemesterRef,
} from "@/lib/data/diniyyah";

const GAYA_PILIH: CSSProperties = {
  minHeight: 44,
  padding: "9px 11px",
  fontSize: "var(--ui-size-input)",
  fontWeight: 400,
  fontFamily: "inherit",
  lineHeight: 1.5,
  minWidth: 0,
  maxWidth: "100%",
  border: "1px solid var(--masukan)",
  borderRadius: "var(--ui-radius-control)",
  background: "var(--permukaan)",
};

function tanggalHariIni(): string {
  const d = new Date();
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
}

/** Label mapel — daftar mapel kini terkelola dari aplikasi. */
function LabelMapel({ mapel }: { mapel: string }) {
  return <>{mapel}</>;
}

export type TabDiniyyah = "harian" | "ujian" | "ringkasan";

const DAFTAR_TAB_DINIYYAH: {
  kunci: TabDiniyyah;
  label: string;
  href: string;
}[] = [
  { kunci: "harian", label: "Harian", href: "/diniyyah" },
  { kunci: "ujian", label: "Ujian", href: "/diniyyah?tab=ujian" },
  { kunci: "ringkasan", label: "Ringkasan", href: "/diniyyah?tab=ringkasan" },
];

/**
 * Isi halaman Diniyyah. Gerbang peran modul (src/lib/akses.ts)
 * dipasang page.tsx lewat PenjagaModul: halaman ini hanya dirender
 * untuk admin & pengajar diniyyah.
 */
export default function IsiHalamanDiniyyah({ tab }: { tab: TabDiniyyah }) {
  const [semuaSantri, setSemuaSantri] = useState<Santri[]>([]);
  const [daftarSemester, setDaftarSemester] = useState<SemesterRef[]>([]);
  const [sumberContoh, setSumberContoh] = useState(false);
  const [peranMasuk, setPeranMasuk] = useState<Peran | null>(null);
  const [idMasuk, setIdMasuk] = useState<string | null>(null);

  // Aksi koreksi nilai tersimpan (ubah & hapus per entri)
  const [editHarianId, setEditHarianId] = useState<string | null>(null);
  const [nilaiEditHarian, setNilaiEditHarian] = useState("");
  const [editUjianId, setEditUjianId] = useState<string | null>(null);
  const [nilaiEditUjian, setNilaiEditUjian] = useState("");
  const [pesanAksi, setPesanAksi] = useState<string | null>(null);
  const [sibukAksi, setSibukAksi] = useState(false);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [muatSelesai, setMuatSelesai] = useState(false);

  const [santriId, setSantriId] = useState<string>("");
  const [mapel, setMapel] = useState<string>(MAPEL_DINIYYAH_CONTOH[0]);

  // Daftar mapel terkelola (tabel diniyyah_mapel / gudang contoh)
  const [daftarMapel, setDaftarMapel] = useState<MapelDiniyyah[]>([]);
  const [mapelTermuat, setMapelTermuat] = useState(false);
  // Keadaan bagian "Kelola mata pelajaran"
  const [namaMapelBaru, setNamaMapelBaru] = useState("");
  const [editMapelId, setEditMapelId] = useState<string | null>(null);
  const [namaEditMapel, setNamaEditMapel] = useState("");
  const [urutanEditMapel, setUrutanEditMapel] = useState("");
  const [pesanMapel, setPesanMapel] = useState<string | null>(null);
  const [sibukMapel, setSibukMapel] = useState(false);

  // Nilai milik santri terpilih
  const [harian, setHarian] = useState<NilaiHarian[]>([]);
  const [ujian, setUjian] = useState<NilaiUjian[]>([]);

  // Form nilai harian
  const [tanggalHarian, setTanggalHarian] = useState<string>(() =>
    tanggalHariIni(),
  );
  const [nilaiHarianInput, setNilaiHarianInput] = useState<string>("");
  const [pesanHarian, setPesanHarian] = useState<string | null>(null);
  const [simpanHarianBerjalan, setSimpanHarianBerjalan] = useState(false);

  // Form nilai ujian — semester dipilih langsung dari daftar semester
  const [semesterUjianId, setSemesterUjianId] = useState<string>("");
  const [nilaiUjianInput, setNilaiUjianInput] = useState<string>("");
  const [pesanUjian, setPesanUjian] = useState<string | null>(null);
  const [simpanUjianBerjalan, setSimpanUjianBerjalan] = useState(false);

  /* Muat daftar santri + semester + mapel sekali; juga target coba lagi. */
  const muatAwal = useCallback(async () => {
    setGalatMuat(null);
    try {
      const [santriHasil, semesterHasil, profilLogin, mapelHasil] =
        await Promise.all([
          ambilDaftarSantri(),
          ambilSemester(),
          ambilProfilLogin(),
          // Daftar mapel boleh gagal sendiri (mis. migrasi tabel mapel
          // belum dijalankan): halaman tetap jalan dengan daftar
          // cadangan, bagian kelola menampilkan pesannya.
          ambilDaftarMapel().catch(() => null),
        ]);
      setPeranMasuk(profilLogin?.peran ?? null);
      setIdMasuk(profilLogin?.id ?? null);
      setSemuaSantri(santriHasil.data);
      setDaftarSemester(semesterHasil.data);
      setSumberContoh(santriHasil.sumberContoh || semesterHasil.sumberContoh);
      if (mapelHasil) {
        setDaftarMapel(mapelHasil.data);
        setMapelTermuat(true);
        // Pilihan mapel awal mengikuti daftar terkelola: pertahankan
        // pilihan lama bila masih aktif; bila tidak, mapel aktif
        // pertama.
        const aktif = mapelHasil.data.filter((m) => m.aktif);
        setMapel((lama) =>
          aktif.some((m) => m.nama === lama)
            ? lama
            : (aktif[0]?.nama ?? lama),
        );
      }
      // Santri TIDAK dipilih otomatis (audit Fase 1): pilihan awal
      // kosong agar nilai tidak berisiko masuk ke anak yang salah.
      // Semester bawaan form ujian (audit Fase 3): semester yang
      // SEDANG BERJALAN menurut tanggal hari ini (rentangnya memuat
      // hari ini), bukan lagi pencarian gasal. Cadangan: semester
      // pertama dari data; kosong tetap kosong (pesan jelas
      // ditampilkan di form ujian — semester tidak dikarang).
      const hariIni = tanggalHariIni();
      const bawaan =
        semesterHasil.data.find(
          (s) =>
            s.tanggalMulai &&
            s.tanggalSelesai &&
            hariIni >= s.tanggalMulai &&
            hariIni <= s.tanggalSelesai,
        ) ?? semesterHasil.data[0];
      if (bawaan) setSemesterUjianId(bawaan.id);
    } catch (e: unknown) {
      setGalatMuat(
        e instanceof Error ? e.message : "Gagal memuat data diniyyah.",
      );
    } finally {
      setMuatSelesai(true);
    }
  }, []);

  useEffect(() => {
    void muatAwal();
  }, [muatAwal]);

  const muatNilai = useCallback(async (id: string) => {
    if (!id) {
      setHarian([]);
      setUjian([]);
      return;
    }
    const [h, u] = await Promise.all([
      ambilNilaiHarianSantri(id),
      ambilNilaiUjianSantri(id),
    ]);
    setHarian(h.data);
    setUjian(u.data);
  }, []);

  useEffect(() => {
    muatNilai(santriId).catch(() => {
      setHarian([]);
      setUjian([]);
    });
  }, [santriId, muatNilai]);

  /* Reset konteks (audit Fase 1): mengganti santri atau mapel
     mengosongkan nilai yang sedang diketik pada KEDUA form, agar
     angka yang dimaksudkan untuk anak/mapel sebelumnya tidak terbawa
     tersimpan ke konteks yang baru. Pesan hasil simpan sebelumnya
     juga dibersihkan karena konteksnya sudah berganti. */
  useEffect(() => {
    setNilaiHarianInput("");
    setNilaiUjianInput("");
    setPesanHarian(null);
    setPesanUjian(null);
    setEditHarianId(null);
    setEditUjianId(null);
    setPesanAksi(null);
  }, [santriId, mapel]);

  const santriTerpilih = useMemo(
    () => semuaSantri.find((s) => s.id === santriId) ?? null,
    [semuaSantri, santriId],
  );

  /* Database asli belum punya satu pun baris semester (mode contoh
     selalu punya semester contoh, jadi keadaan ini khusus mode asli):
     nilai ujian belum bisa diisi sampai admin membuat semester. */
  const semesterBelumAda =
    muatSelesai && !sumberContoh && daftarSemester.length === 0;

  /* Mode pantauan admin: hanya mode Supabase dengan peran admin
     terkonfirmasi — formulir harian & ujian disembunyikan, tab
     Ringkasan dan pemilih santri/mapel tetap tampil. */
  const pantauanAdmin =
    !sumberContoh && peranMasuk !== null && !bolehInput(peranMasuk, "diniyyah");

  /* Nama mapel AKTIF dari daftar terkelola — sumber chip pilihan &
     baris ringkasan. Bila daftar belum termuat/kosong, cadangan
     konstanta contoh agar halaman tetap berfungsi. */
  const namaMapelAktif = useMemo(() => {
    const aktif = daftarMapel.filter((m) => m.aktif).map((m) => m.nama);
    return aktif.length > 0 ? aktif : MAPEL_DINIYYAH_CONTOH;
  }, [daftarMapel]);

  /* Kelola mapel hanya untuk admin & pengajar diniyyah (RLS tabel
     diniyyah_mapel menegakkan hal yang sama di database). Mode
     contoh: boleh, karena semua datanya fiktif. */
  const bolehKelolaMapel =
    sumberContoh ||
    peranMasuk === "admin" ||
    peranMasuk === "pengajar_diniyyah";

  const ringkasan = useMemo(
    () => hitungRingkasanMapel(harian, ujian, namaMapelAktif),
    [harian, ujian, namaMapelAktif],
  );

  /* Nilai yang SUDAH tercatat untuk konteks form saat ini (audit
     Fase 3): bila ada, form menampilkan "Nilai saat ini: X" dan
     tombol simpan berubah menjadi "Perbarui nilai" — pengajar
     sadar ia memperbarui catatan yang ada (upsert di lapisan data),
     bukan membuat nilai baru. */
  const nilaiHarianAda = useMemo(
    () =>
      harian.find((n) => n.tanggal === tanggalHarian && n.mapel === mapel) ??
      null,
    [harian, tanggalHarian, mapel],
  );
  const nilaiUjianAda = useMemo(
    () =>
      ujian.find(
        (u) => u.semesterId === semesterUjianId && u.mapel === mapel,
      ) ?? null,
    [ujian, semesterUjianId, mapel],
  );

  async function tanganiSimpanHarian() {
    setPesanHarian(null);
    const nilai = Number(nilaiHarianInput);
    if (!santriId) {
      setPesanHarian("Pilih santri dulu.");
      return;
    }
    if (nilaiHarianInput.trim() === "" || Number.isNaN(nilai)) {
      setPesanHarian("Nilai harian wajib diisi dengan angka 0–100.");
      return;
    }
    if (nilai < 0 || nilai > 100) {
      setPesanHarian("Nilai harian harus antara 0 sampai 100.");
      return;
    }
    setSimpanHarianBerjalan(true);
    try {
      const hasil = await simpanNilaiHarian({
        santriId,
        tanggal: tanggalHarian,
        mapel,
        nilai,
      });
      setPesanHarian(
        `Tersimpan: nilai harian ${mapel} untuk ${santriTerpilih?.nama ?? "santri terpilih"} tanggal ${hasil.data.tanggal} = ${formatNilai(hasil.data.nilai)}.` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara di halaman ini.)"
            : ""),
      );
      setNilaiHarianInput("");
      await muatNilai(santriId);
    } catch (e: unknown) {
      setPesanHarian(
        e instanceof Error ? e.message : "Gagal menyimpan nilai harian.",
      );
    } finally {
      setSimpanHarianBerjalan(false);
    }
  }

  async function tanganiSimpanUjian() {
    setPesanUjian(null);
    const nilai = Number(nilaiUjianInput);
    if (!santriId) {
      setPesanUjian("Pilih santri dulu.");
      return;
    }
    if (!semesterUjianId) {
      setPesanUjian(
        sumberContoh
          ? "Daftar semester belum tersedia."
          : "Belum ada semester yang bisa dipilih — semester harus dibuat oleh admin terlebih dahulu.",
      );
      return;
    }
    if (nilaiUjianInput.trim() === "" || Number.isNaN(nilai)) {
      setPesanUjian("Nilai ujian wajib diisi dengan angka 0–100.");
      return;
    }
    if (nilai < 0 || nilai > 100) {
      setPesanUjian("Nilai ujian harus antara 0 sampai 100.");
      return;
    }
    setSimpanUjianBerjalan(true);
    try {
      const hasil = await simpanNilaiUjian({
        santriId,
        semesterId: semesterUjianId,
        mapel,
        nilai,
      });
      setPesanUjian(
        `Tersimpan: nilai ujian ${hasil.data.semesterNama} (${LABEL_SEMESTER[hasil.data.jenisSemester]}) mapel ${mapel} untuk ${santriTerpilih?.nama ?? "santri terpilih"} = ${formatNilai(hasil.data.nilai)}.` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara di halaman ini.)"
            : ""),
      );
      setNilaiUjianInput("");
      await muatNilai(santriId);
    } catch (e: unknown) {
      setPesanUjian(
        e instanceof Error ? e.message : "Gagal menyimpan nilai ujian.",
      );
    } finally {
      setSimpanUjianBerjalan(false);
    }
  }

  /* Aksi ubah/hapus nilai tersimpan: tampil untuk Admin Utama dan
     pengisi pemilik entri (penegakan asli policy nilai_harian_ubah /
     nilai_harian_hapus / ujian_diniyyah_ubah / ujian_diniyyah_hapus
     di database). Mode contoh: semua entri boleh dikelola (fiktif). */
  function bolehKelolaNilai(pengisiId: string | null): boolean {
    if (sumberContoh) return true;
    if (peranMasuk === "admin") return true;
    return idMasuk !== null && pengisiId === idMasuk;
  }

  function periksaNilaiEdit(teks: string): number | null {
    const nilai = Number(teks);
    if (teks.trim() === "" || Number.isNaN(nilai) || nilai < 0 || nilai > 100) {
      return null;
    }
    return nilai;
  }

  async function tanganiSimpanUbahHarian(n: NilaiHarian) {
    const nilai = periksaNilaiEdit(nilaiEditHarian);
    if (nilai === null) {
      setPesanAksi("Nilai harus berupa angka 0 sampai 100.");
      return;
    }
    setSibukAksi(true);
    setPesanAksi(null);
    try {
      await ubahNilaiHarian(n.id, nilai);
      setEditHarianId(null);
      setPesanAksi(
        `Nilai harian ${n.mapel} tanggal ${n.tanggal} diperbarui menjadi ${formatNilai(nilai)}.`,
      );
      await muatNilai(santriId);
    } catch (e: unknown) {
      setPesanAksi(e instanceof Error ? e.message : "Gagal mengubah nilai.");
    } finally {
      setSibukAksi(false);
    }
  }

  async function tanganiHapusHarian(n: NilaiHarian) {
    if (
      !window.confirm(
        `Hapus nilai harian ${n.mapel} tanggal ${n.tanggal} (nilai ${formatNilai(n.nilai)})? Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      return;
    }
    setSibukAksi(true);
    setPesanAksi(null);
    try {
      await hapusNilaiHarian(n.id);
      if (editHarianId === n.id) setEditHarianId(null);
      setPesanAksi(`Nilai harian ${n.mapel} tanggal ${n.tanggal} dihapus.`);
      await muatNilai(santriId);
    } catch (e: unknown) {
      setPesanAksi(e instanceof Error ? e.message : "Gagal menghapus nilai.");
    } finally {
      setSibukAksi(false);
    }
  }

  async function tanganiSimpanUbahUjian(u: NilaiUjian) {
    const nilai = periksaNilaiEdit(nilaiEditUjian);
    if (nilai === null) {
      setPesanAksi("Nilai harus berupa angka 0 sampai 100.");
      return;
    }
    setSibukAksi(true);
    setPesanAksi(null);
    try {
      await ubahNilaiUjian(u.id, nilai);
      setEditUjianId(null);
      setPesanAksi(
        `Nilai ujian ${u.mapel} (${u.semesterNama}) diperbarui menjadi ${formatNilai(nilai)}.`,
      );
      await muatNilai(santriId);
    } catch (e: unknown) {
      setPesanAksi(e instanceof Error ? e.message : "Gagal mengubah nilai.");
    } finally {
      setSibukAksi(false);
    }
  }

  async function tanganiHapusUjian(u: NilaiUjian) {
    if (
      !window.confirm(
        `Hapus nilai ujian ${u.mapel} (${u.semesterNama}, nilai ${formatNilai(u.nilai)})? Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      return;
    }
    setSibukAksi(true);
    setPesanAksi(null);
    try {
      await hapusNilaiUjian(u.id);
      if (editUjianId === u.id) setEditUjianId(null);
      setPesanAksi(`Nilai ujian ${u.mapel} (${u.semesterNama}) dihapus.`);
      await muatNilai(santriId);
    } catch (e: unknown) {
      setPesanAksi(e instanceof Error ? e.message : "Gagal menghapus nilai.");
    } finally {
      setSibukAksi(false);
    }
  }

  /* ---------- Kelola mata pelajaran (admin & pengajar diniyyah) ---- */

  /** Muat ulang daftar mapel setelah perubahan; jaga pilihan mapel
      tetap menunjuk mapel aktif (pindah ke mapel aktif pertama bila
      yang terpilih barusan dihapus/dinonaktifkan). */
  const muatUlangMapel = useCallback(async () => {
    const hasil = await ambilDaftarMapel();
    setDaftarMapel(hasil.data);
    setMapelTermuat(true);
    const aktif = hasil.data.filter((m) => m.aktif);
    setMapel((lama) =>
      aktif.some((m) => m.nama === lama) ? lama : (aktif[0]?.nama ?? lama),
    );
  }, []);

  async function tanganiTambahMapel() {
    setPesanMapel(null);
    if (!namaMapelBaru.trim()) {
      setPesanMapel("Isi dulu nama mata pelajaran barunya.");
      return;
    }
    setSibukMapel(true);
    try {
      const hasil = await tambahMapel(namaMapelBaru);
      setNamaMapelBaru("");
      setPesanMapel(
        `Mapel "${hasil.data.nama}" ditambahkan dan langsung bisa dipilih.` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara di halaman ini.)"
            : ""),
      );
      await muatUlangMapel();
    } catch (e: unknown) {
      setPesanMapel(
        e instanceof Error ? e.message : "Gagal menambah mata pelajaran.",
      );
    } finally {
      setSibukMapel(false);
    }
  }

  async function tanganiSimpanUbahMapel(m: MapelDiniyyah) {
    setPesanMapel(null);
    const urutan = Number(urutanEditMapel);
    if (
      urutanEditMapel.trim() === "" ||
      Number.isNaN(urutan) ||
      urutan < 0 ||
      !Number.isInteger(urutan)
    ) {
      setPesanMapel("Urutan harus berupa bilangan bulat 0 atau lebih.");
      return;
    }
    setSibukMapel(true);
    try {
      await ubahMapel(m.id, { nama: namaEditMapel, urutan });
      setEditMapelId(null);
      setPesanMapel(`Mapel diperbarui menjadi "${namaEditMapel.trim()}".`);
      await muatUlangMapel();
    } catch (e: unknown) {
      setPesanMapel(
        e instanceof Error ? e.message : "Gagal mengubah mata pelajaran.",
      );
    } finally {
      setSibukMapel(false);
    }
  }

  async function tanganiAktifMapel(m: MapelDiniyyah) {
    setPesanMapel(null);
    setSibukMapel(true);
    try {
      const hasil = await ubahMapel(m.id, { aktif: !m.aktif });
      setPesanMapel(
        hasil.data.aktif
          ? `Mapel "${hasil.data.nama}" diaktifkan kembali.`
          : `Mapel "${hasil.data.nama}" dinonaktifkan — hilang dari pilihan isian, nilai lamanya tetap tersimpan.`,
      );
      await muatUlangMapel();
    } catch (e: unknown) {
      setPesanMapel(
        e instanceof Error ? e.message : "Gagal mengubah status mapel.",
      );
    } finally {
      setSibukMapel(false);
    }
  }

  async function tanganiHapusMapel(m: MapelDiniyyah) {
    if (
      !window.confirm(
        `Hapus mapel "${m.nama}" dari daftar? Mapel yang sudah memiliki nilai tidak dapat dihapus dan akan ditolak dengan penjelasan.`,
      )
    ) {
      return;
    }
    setPesanMapel(null);
    setSibukMapel(true);
    try {
      await hapusMapel(m.id);
      if (editMapelId === m.id) setEditMapelId(null);
      setPesanMapel(`Mapel "${m.nama}" dihapus dari daftar.`);
      await muatUlangMapel();
    } catch (e: unknown) {
      setPesanMapel(
        e instanceof Error ? e.message : "Gagal menghapus mata pelajaran.",
      );
    } finally {
      setSibukMapel(false);
    }
  }

  return (
    <div className={styles.root}>
      {sumberContoh && (
        <PenandaTahap teks="DATA CONTOH · FIKSI" />
      )}
      <header className="master-modul-hero"><div><h1 className="judul-halaman">Diniyyah</h1>
      <p className="subjudul">
        Nilai harian dan nilai ujian semester gasal dan genap beserta
        rata-ratanya.
      </p></div></header>
      {santriTerpilih&&<TombolLaporan laporan={{judul:"Nilai diniyyah "+santriTerpilih.nama,cakupan:santriTerpilih.kelasNama+" · seluruh mata pelajaran",contoh:sumberContoh,catatan:"Rata-rata gabungan memakai rumus sementara.",bagian:[nilaiHarianLaporan(harian.filter(r=>r.santriId===santriId),[santriTerpilih]),nilaiUjianLaporan(ujian.filter(r=>r.santriId===santriId),[santriTerpilih])]}} muat={async()=>{const [h,u]=await Promise.all([ambilNilaiHarianSantri(santriTerpilih.id),ambilNilaiUjianSantri(santriTerpilih.id)]);return {judul:"Nilai diniyyah "+santriTerpilih.nama,cakupan:santriTerpilih.kelasNama+" · seluruh mata pelajaran",contoh:h.sumberContoh||u.sumberContoh,catatan:"Rata-rata gabungan memakai rumus sementara.",bagian:[nilaiHarianLaporan(h.data,[santriTerpilih]),nilaiUjianLaporan(u.data,[santriTerpilih]),ringkasanMapelLaporan(hitungRingkasanMapel(h.data,u.data,namaMapelAktif),santriTerpilih)]}}} nonaktif={!muatSelesai||!!galatMuat}/>}


      {galatMuat && (
        <KartuGalat pesan={galatMuat} onCobaLagi={() => void muatAwal()} />
      )}

      <nav aria-label="Bagian diniyyah" className={styles.tabs}>
        {DAFTAR_TAB_DINIYYAH.map((t) => {
          const aktif = tab === t.kunci;
          return (
            <Link
              key={t.kunci}
              aria-current={aktif ? "page" : undefined}
              href={t.href}
            >
              <Ikon nama={t.kunci === "harian" ? "pena" : t.kunci === "ujian" ? "kehadiran" : "grafik"} ukuran={20} />
              <span>{t.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className={styles.panel}>
        {/* ------------ Pilih santri & mapel ------------ */}
        <section className={`kartu diniyyah-bagian ${styles.card}`}>
          <h2>Santri & mata pelajaran</h2>
          <div className="formulir" style={{ maxWidth: "100%" }}>
            <label>
              Santri
              <select
                value={santriId}
                onChange={(e) => setSantriId(e.target.value)}
                style={GAYA_PILIH}
              >
                <option value="">
                  {semuaSantri.length === 0
                    ? "Belum ada santri"
                    : "Pilih santri…"}
                </option>
                {semuaSantri.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama} — Kelas {s.kelasTingkat}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <span
                style={{
                  display: "block",
                  fontSize: "calc(13px * var(--skala-teks, 1))",
                  fontWeight: 600,
                  marginBottom: 6,
                }}
              >
                Mata pelajaran
              </span>
              <div
                className="grup-chip"
                role="group"
                aria-label="Mata pelajaran"
              >
                {namaMapelAktif.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="chip"
                    aria-pressed={mapel === m}
                    onClick={() => setMapel(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

        </section>

        {/* ------------ Form nilai harian ------------ */}
        {tab === "harian" && (
          <section className={`kartu diniyyah-bagian ${styles.card}`}>
            <h2>Nilai harian</h2>
            <p>
              Satu nilai per tanggal dan mata pelajaran. Data pada tanggal yang sama akan diperbarui.
            </p>
            {pantauanAdmin ? (
              <p className="catatan-pantauan" role="note">
                {pesanModePantauan("pengajar diniyyah")}
              </p>
            ) : (
              <div className="formulir" style={{ maxWidth: "100%" }}>
                <label>
                  Tanggal
                  <input
                    type="date"
                    value={tanggalHarian}
                    onChange={(e) => setTanggalHarian(e.target.value)}
                  />
                </label>
                <label>
                  Mapel terpilih: <LabelMapel mapel={mapel} />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    inputMode="decimal"
                    placeholder="Nilai 0–100"
                    value={nilaiHarianInput}
                    onChange={(e) => setNilaiHarianInput(e.target.value)}
                  />
                </label>
                {nilaiHarianAda && (
                  <p
                    className="catatan-kaki"
                    style={{ margin: 0 }}
                    aria-live="polite"
                  >
                    Nilai saat ini:{" "}
                    <strong>{formatNilai(nilaiHarianAda.nilai)}</strong> — sudah
                    ada nilai {mapel} untuk tanggal {tanggalHarian}; menyimpan
                    akan memperbaruinya.
                  </p>
                )}
                <p className="catatan-kaki" style={{ margin: 0 }}>
                  {santriTerpilih ? (
                    <>
                      Santri terpilih:{" "}
                      <strong>
                        {santriTerpilih.nama} — Kelas{" "}
                        {santriTerpilih.kelasTingkat}
                      </strong>
                    </>
                  ) : (
                    "Pilih santri terlebih dahulu — nilai tidak akan tersimpan sebelum santri dipilih."
                  )}
                </p>
                <button
                  type="button"
                  className="tombol"
                  onClick={tanganiSimpanHarian}
                  disabled={simpanHarianBerjalan || !santriId}
                >
                  {simpanHarianBerjalan && <Putaran />} {simpanHarianBerjalan
                    ? "Menyimpan…"
                    : nilaiHarianAda
                      ? "Perbarui nilai"
                      : "Simpan nilai harian"}
                </button>
              </div>
            )}
            {pesanHarian && (
              <p
                className="catatan-kaki"
                role="status"
                style={{ marginTop: 10 }}
              >
                {pesanHarian}
              </p>
            )}
          </section>
        )}

        {/* ------------ Form nilai ujian ------------ */}
        {tab === "ujian" && (
          <section className={`kartu diniyyah-bagian ${styles.card}`}>
            <h2>Nilai ujian semester</h2>
            <p>
              Nilai ujian per mapel untuk semester gasal atau genap
              {santriTerpilih ? ` — santri: ${santriTerpilih.nama}` : ""}.
            </p>
            {semesterBelumAda && (
              <p>
                <strong>Belum ada data semester.</strong> Semester gasal/genap
                harus dibuat oleh admin terlebih dahulu — selama belum ada,
                nilai ujian belum bisa diisi. Nilai harian di atas tetap bisa
                diisi seperti biasa.
              </p>
            )}
            {pantauanAdmin ? (
              <p className="catatan-pantauan" role="note">
                {pesanModePantauan("pengajar diniyyah")}
              </p>
            ) : (
              <div className="formulir" style={{ maxWidth: "100%" }}>
                <label>
                  Semester
                  <select
                    value={semesterUjianId}
                    onChange={(e) => setSemesterUjianId(e.target.value)}
                    style={GAYA_PILIH}
                    disabled={daftarSemester.length === 0}
                  >
                    {daftarSemester.length === 0 && (
                      <option value="">Belum ada semester</option>
                    )}
                    {daftarSemester.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama} — {s.tahunAjaran} ({LABEL_SEMESTER[s.jenis]})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Mapel terpilih: <LabelMapel mapel={mapel} />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    inputMode="decimal"
                    placeholder="Nilai 0–100"
                    value={nilaiUjianInput}
                    onChange={(e) => setNilaiUjianInput(e.target.value)}
                    disabled={daftarSemester.length === 0}
                  />
                </label>
                {nilaiUjianAda && (
                  <p
                    className="catatan-kaki"
                    style={{ margin: 0 }}
                    aria-live="polite"
                  >
                    Nilai saat ini:{" "}
                    <strong>{formatNilai(nilaiUjianAda.nilai)}</strong> — sudah
                    ada nilai ujian {mapel} untuk semester ini (
                    {nilaiUjianAda.semesterNama}); menyimpan akan
                    memperbaruinya.
                  </p>
                )}
                <p className="catatan-kaki" style={{ margin: 0 }}>
                  {santriTerpilih ? (
                    <>
                      Santri terpilih:{" "}
                      <strong>
                        {santriTerpilih.nama} — Kelas{" "}
                        {santriTerpilih.kelasTingkat}
                      </strong>
                    </>
                  ) : (
                    "Pilih santri terlebih dahulu — nilai tidak akan tersimpan sebelum santri dipilih."
                  )}
                </p>
                <button
                  type="button"
                  className="tombol"
                  onClick={tanganiSimpanUjian}
                  disabled={
                    simpanUjianBerjalan || !santriId || !semesterUjianId
                  }
                >
                  {simpanUjianBerjalan && <Putaran />} {simpanUjianBerjalan
                    ? "Menyimpan…"
                    : nilaiUjianAda
                      ? "Perbarui nilai"
                      : "Simpan nilai ujian"}
                </button>
              </div>
            )}
            {pesanUjian && (
              <p
                className="catatan-kaki"
                role="status"
                style={{ marginTop: 10 }}
              >
                {pesanUjian}
              </p>
            )}
          </section>
        )}

        {/* ------------ Tabel ringkasan per mapel ------------ */}
        {tab === "ringkasan" && (
          <section className={`kartu diniyyah-bagian ${styles.card}`}>
            <h2>
              {santriTerpilih ? `Nilai ${santriTerpilih.nama} per mapel` : "Ringkasan per mata pelajaran"}
            </h2>
            <p>
              Rata-rata gabungan menggunakan <strong>rumus sementara</strong> (rata-rata sederhana).
            </p>
            {pesanAksi && (
              <p className="catatan-kaki" role="status">
                {pesanAksi}
              </p>
            )}
            {!santriTerpilih ? <div className={styles.empty}><Ikon nama="santri" ukuran={26} /><strong>Pilih santri</strong><p>Ringkasan nilai akan muncul setelah santri dipilih.</p></div> : <>
            <div className={styles.recordGrid}>
              {ringkasan.map((r) => (
                <article key={r.mapel} className={styles.record}>
                  <div className={styles.recordHead}>
                    <h3>{r.mapel}</h3>
                    <div className={styles.average}><span>Gabungan</span><strong>{formatNilai(r.rataGabungan)}</strong></div>
                  </div>
                  <dl className={styles.scores}>
                    <div><dt>Harian</dt><dd>{formatNilai(r.rataHarian)}</dd>{r.jumlahNilaiHarian > 0 && <small>{r.jumlahNilaiHarian} nilai</small>}</div>
                    <div><dt>Ujian gasal</dt><dd>{formatNilai(r.ujianGasal)}</dd></div>
                    <div><dt>Ujian genap</dt><dd>{formatNilai(r.ujianGenap)}</dd></div>
                  </dl>
                </article>
              ))}
            </div>
            <h3 className="diniyyah-subbagian">
              Rincian nilai harian terakhir
            </h3>
            {harian.length === 0 ? (
              <p>Belum ada nilai harian untuk santri ini.</p>
            ) : (
              <div style={{ display: "grid", gap: 6 }}>
                {harian.slice(0, 10).map((n) => (
                  <div
                    key={n.id}
                    className={styles.gradeRow}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                      paddingBottom: 6,
                      borderBottom: "1px solid var(--garis)",
                      fontSize: "calc(13px * var(--skala-teks, 1))",
                    }}
                  >
                    <span>
                      {n.tanggal} · <LabelMapel mapel={n.mapel} />
                    </span>
                    {editHarianId === n.id ? (
                      <span
                        style={{
                          display: "flex",
                          gap: 6,
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          inputMode="decimal"
                          value={nilaiEditHarian}
                          onChange={(e) => setNilaiEditHarian(e.target.value)}
                          aria-label={`Nilai baru ${n.mapel} ${n.tanggal}`}
                          className="masukan" style={{ width: 80, minHeight: 44 }}
                        />
                        <button
                          type="button"
                          className="tombol tombol-kecil"
                          onClick={() => void tanganiSimpanUbahHarian(n)}
                          disabled={sibukAksi}
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          className="tombol tombol-kecil tombol-sekunder"
                          onClick={() => setEditHarianId(null)}
                        >
                          Batal
                        </button>
                      </span>
                    ) : (
                      <span
                        style={{
                          display: "flex",
                          gap: 6,
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <strong style={{ fontVariantNumeric: "tabular-nums" }}>
                          {formatNilai(n.nilai)}
                        </strong>
                        {bolehKelolaNilai(n.pengisiId) && (
                          <>
                            <button
                              type="button"
                              className="tombol tombol-kecil tombol-sekunder"
                              onClick={() => {
                                setEditHarianId(n.id);
                                setNilaiEditHarian(String(n.nilai));
                                setPesanAksi(null);
                              }}
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              className={`tombol tombol-kecil tombol-sekunder ${styles.danger}`}
                              onClick={() => void tanganiHapusHarian(n)}
                              disabled={sibukAksi}
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <h3 className="diniyyah-subbagian">
              Rincian nilai ujian
            </h3>
            {ujian.length === 0 ? (
              <p>Belum ada nilai ujian untuk santri ini.</p>
            ) : (
              <div style={{ display: "grid", gap: 6 }}>
                {ujian.map((u) => (
                  <div
                    key={u.id}
                    className={styles.gradeRow}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                      paddingBottom: 6,
                      borderBottom: "1px solid var(--garis)",
                      fontSize: "calc(13px * var(--skala-teks, 1))",
                    }}
                  >
                    <span>
                      {u.semesterNama} ({LABEL_SEMESTER[u.jenisSemester]}) ·{" "}
                      <LabelMapel mapel={u.mapel} />
                    </span>
                    {editUjianId === u.id ? (
                      <span
                        style={{
                          display: "flex",
                          gap: 6,
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          inputMode="decimal"
                          value={nilaiEditUjian}
                          onChange={(e) => setNilaiEditUjian(e.target.value)}
                          aria-label={`Nilai ujian baru ${u.mapel} ${u.semesterNama}`}
                          className="masukan" style={{ width: 80, minHeight: 44 }}
                        />
                        <button
                          type="button"
                          className="tombol tombol-kecil"
                          onClick={() => void tanganiSimpanUbahUjian(u)}
                          disabled={sibukAksi}
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          className="tombol tombol-kecil tombol-sekunder"
                          onClick={() => setEditUjianId(null)}
                        >
                          Batal
                        </button>
                      </span>
                    ) : (
                      <span
                        style={{
                          display: "flex",
                          gap: 6,
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <strong style={{ fontVariantNumeric: "tabular-nums" }}>
                          {formatNilai(u.nilai)}
                        </strong>
                        {bolehKelolaNilai(u.pengisiId) && (
                          <>
                            <button
                              type="button"
                              className="tombol tombol-kecil tombol-sekunder"
                              onClick={() => {
                                setEditUjianId(u.id);
                                setNilaiEditUjian(String(u.nilai));
                                setPesanAksi(null);
                              }}
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              className={`tombol tombol-kecil tombol-sekunder ${styles.danger}`}
                              onClick={() => void tanganiHapusUjian(u)}
                              disabled={sibukAksi}
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            </>}
          </section>
        )}
      </div>
          {/* Kelola mata pelajaran — hanya admin & pengajar diniyyah
              (mode contoh: boleh, datanya fiktif). Ditaruh sebagai
              rincian terlipat agar kartu kerja harian tetap ringkas. */}
          {bolehKelolaMapel && (
            <details className="rincian" style={{ marginTop: 14 }}>
              <summary>Kelola mata pelajaran</summary>
              <div>
                {!mapelTermuat ? (
                  <p className="catatan-kaki">
                    Daftar mapel terkelola belum dapat dimuat (pada mode
                    Supabase, tabel mapel dibuat lewat migrasi
                    20261121150000). Pilihan mapel di atas sementara memakai
                    daftar cadangan.
                  </p>
                ) : (
                  <>
                    <div style={{ display: "grid", gap: 8 }}>
                      {daftarMapel.map((m) => (
                        <div
                          key={m.id}
                          className={styles.gradeRow}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 10,
                            flexWrap: "wrap",
                            paddingBottom: 8,
                            borderBottom: "1px solid var(--garis)",
                            fontSize: "calc(13px * var(--skala-teks, 1))",
                          }}
                        >
                          {editMapelId === m.id ? (
                            <span
                              style={{
                                display: "flex",
                                gap: 6,
                                alignItems: "center",
                                flexWrap: "wrap",
                              }}
                            >
                              <input
                                type="text"
                                value={namaEditMapel}
                                onChange={(e) =>
                                  setNamaEditMapel(e.target.value)
                                }
                                aria-label="Nama mapel"
                                className="masukan" style={{ minHeight: 44, maxWidth: 200 }}
                              />
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={urutanEditMapel}
                                onChange={(e) =>
                                  setUrutanEditMapel(e.target.value)
                                }
                                aria-label="Urutan tampil"
                                className="masukan" style={{ width: 76, minHeight: 44 }}
                              />
                              <button
                                type="button"
                                className="tombol tombol-kecil"
                                onClick={() => void tanganiSimpanUbahMapel(m)}
                                disabled={sibukMapel}
                              >
                                Simpan
                              </button>
                              <button
                                type="button"
                                className="tombol tombol-kecil tombol-sekunder"
                                onClick={() => setEditMapelId(null)}
                              >
                                Batal
                              </button>
                            </span>
                          ) : (
                            <>
                              <span>
                                <strong>{m.nama}</strong>{" "}
                                <span
                                  style={{
                                    color: "var(--teks-redup)",
                                    fontSize: 12,
                                  }}
                                >
                                  urutan {m.urutan} ·{" "}
                                  {m.aktif ? "aktif" : "nonaktif"}
                                </span>
                              </span>
                              <span
                                style={{
                                  display: "flex",
                                  gap: 6,
                                  flexWrap: "wrap",
                                }}
                              >
                                <button
                                  type="button"
                                  className="tombol tombol-kecil tombol-sekunder"
                                  onClick={() => {
                                    setEditMapelId(m.id);
                                    setNamaEditMapel(m.nama);
                                    setUrutanEditMapel(String(m.urutan));
                                    setPesanMapel(null);
                                  }}
                                >
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  className="tombol tombol-kecil tombol-sekunder"
                                  onClick={() => void tanganiAktifMapel(m)}
                                  disabled={sibukMapel}
                                >
                                  {m.aktif ? "Nonaktifkan" : "Aktifkan"}
                                </button>
                                <button
                                  type="button"
                                  className={`tombol tombol-kecil tombol-sekunder ${styles.danger}`}
                                  onClick={() => void tanganiHapusMapel(m)}
                                  disabled={sibukMapel}
                                >
                                  Hapus
                                </button>
                              </span>
                            </>
                          )}
                        </div>
                      ))}
                      {daftarMapel.length === 0 && (
                        <p style={{ margin: 0 }}>
                          Belum ada mata pelajaran terdaftar — tambahkan yang
                          pertama di bawah ini.
                        </p>
                      )}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        flexWrap: "wrap",
                        alignItems: "center",
                        marginTop: 12,
                      }}
                    >
                      <input
                        type="text"
                        value={namaMapelBaru}
                        onChange={(e) => setNamaMapelBaru(e.target.value)}
                        placeholder="Nama mapel baru, mis. Akhlak"
                        aria-label="Nama mata pelajaran baru"
                        className="masukan" style={{ minHeight: 44, flex: "1 1 200px" }}
                      />
                      <button
                        type="button"
                        className="tombol"
                        onClick={() => void tanganiTambahMapel()}
                        disabled={sibukMapel || !namaMapelBaru.trim()}
                      >
                        {sibukMapel && <Putaran />} Tambah mapel
                      </button>
                    </div>
                  </>
                )}
                {pesanMapel && (
                  <p
                    className="catatan-kaki"
                    role="status"
                    style={{ marginTop: 10 }}
                  >
                    {pesanMapel}
                  </p>
                )}
              </div>
            </details>
          )}
      {/* Penanda jujur: daftar mapel kini terkelola dari aplikasi;
          yang belum final tinggal rumus rata-rata. Kotak ini ringkas
          satu baris yang bisa dibuka (audit Fase 3). */}
      <details className="rincian">
        <summary>Jadwal & konfigurasi akademik</summary>
        <div>
          <p>Slot kegiatan: {SLOT_DINIYYAH.join(" · ")}.</p>
          <p>
            <strong>Daftar mata pelajaran dikelola dari aplikasi.</strong>{" "}
            Admin &amp; pengajar diniyyah dapat menambah, mengubah,
            menonaktifkan, dan menghapus mapel lewat bagian &ldquo;Kelola
            mata pelajaran&rdquo; di bagian bawah halaman. Isi awal daftar (Nahwu, Shorof, Fiqih, Tauhid) adalah
            contoh umum madrasah — sesuaikan dengan jadwal resmi pondok dari
            sana. Mapel yang sudah memiliki nilai tidak dapat diganti nama
            atau dihapus, agar riwayat nilai santri tidak hilang;
            nonaktifkan saja bila tidak dipakai lagi.
          </p>
          <p>
            <strong>Rata-rata masih rumus sementara.</strong>{" "}
            {CATATAN_RUMUS_SEMENTARA}
          </p>
        </div>
      </details>

    </div>
  );
}
