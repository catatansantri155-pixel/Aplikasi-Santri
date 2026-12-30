"use client";
import PilihCari from "@/components/PilihCari";
import Link from "next/link";
import { Ikon } from "@/components/Ikon";
import TombolLaporan from "@/components/TombolLaporan";
import { bagian } from "@/lib/laporan-unduh";

import styles from "../akademik-ui.module.css";
import { Putaran, RangkaKartu, PenandaMuat } from "@/components/Muat";

/**
 * Isi Halaman Ekstrakurikuler (komponen klien) — meniru struktur
 * app/diniyyah/IsiDiniyyah.tsx (tab Harian, Ujian, Ringkasan):
 * 1) Pilih santri (PilihCari) & kegiatan (PilihCari dari daftar
 *    terkelola, atau ketik bebas bila kegiatan belum terdaftar).
 * 2) Form nilai harian (tanggal + kegiatan + nilai) dan form nilai
 *    ujian per semester (gasal/genap, dipilih dari data semester).
 * 3) Daftar nilai harian & ujian santri terpilih.
 * 4) Tambah kegiatan baru ke daftar terkelola.
 *
 * Mode pantauan admin (keputusan user 4 Nov 2026, ditegaskan
 * 20 Des 2026): untuk ADMIN formulir nilai disembunyikan — pemilih
 * santri/kegiatan, daftar nilai, dan tambah kegiatan tetap tampil;
 * yang mengisi nilai/kehadiran/ujian hanya pengajar
 * ekstrakurikuler, ditegakkan juga RLS database (migrasi
 * 20261220140000), bukan hanya tampilan.
 *
 * Bila tabel ekstrakurikuler belum ada di database (migrasi belum
 * dijalankan), lapisan data melempar pesan ramah yang ditampilkan
 * apa adanya; pilihan kegiatan sementara memakai daftar cadangan.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PenandaTahap from "@/components/PenandaTahap";
import KartuGalat from "@/components/KartuGalat";
import { ambilDaftarSantri, supabaseTerhubung, type Santri } from "@/lib/data/santri";
import { bolehInputSemuaPeran } from "@/lib/akses";
import { ambilProfilLogin } from "@/lib/sesi";
import type { Peran } from "@/lib/peran";
import {
  KEGIATAN_EKSTRAKURIKULER_CONTOH,
  LABEL_SEMESTER,
  ambilDaftarKegiatan,
  ambilNilaiHarianSantri,
  ambilNilaiUjianSantri,
  ambilSemester,
  formatNilai,
  simpanNilaiHarian,
  simpanNilaiUjian,
  tambahKegiatan,
  type KegiatanEkstrakurikuler,
  type NilaiHarianEkstrakurikuler,
  type NilaiUjianEkstrakurikuler,
  type SemesterRef,
} from "@/lib/data/ekstrakurikuler";

const PESAN_PANTAUAN_EKSTRAKURIKULER =
  "Mode pantauan admin — nilai dan kehadiran ekstrakurikuler " +
  "hanya diisi pengajar ekstrakurikuler; admin memantau daftar " +
  "nilainya pada tab Ringkasan.";

function tanggalHariIni(): string {
  const d = new Date();
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
}

/**
 * Isi halaman Ekstrakurikuler. Gerbang peran modul (src/lib/akses.ts)
 * dipasang page.tsx lewat PenjagaModul: halaman ini hanya dirender
 * untuk admin & pengajar ekstrakurikuler.
 */
export type TabEkstrakurikuler = "harian" | "ujian" | "ringkasan";
const DAFTAR_TAB = [
  { kunci: "harian", label: "Harian", ikon: "pena" },
  { kunci: "ujian", label: "Ujian", ikon: "kehadiran" },
  { kunci: "ringkasan", label: "Ringkasan", ikon: "grafik" },
] as const;

export default function IsiHalamanEkstrakurikuler({ tab }: { tab: TabEkstrakurikuler | null }) {
  const [semuaSantri, setSemuaSantri] = useState<Santri[]>([]);
  const [daftarSemester, setDaftarSemester] = useState<SemesterRef[]>([]);
  const [sumberContoh, setSumberContoh] = useState(false);
  const [peranMasuk, setPeranMasuk] = useState<Peran | null>(null);
  const [semuaPeranMasuk, setSemuaPeranMasuk] = useState<Peran[]>([]);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [muatSelesai, setMuatSelesai] = useState(false);

  const [santriId, setSantriId] = useState<string>("");
  // Kegiatan terpilih dari daftar terkelola; kegiatanBebas (ketik
  // sendiri) menang bila terisi — untuk kegiatan yang belum terdaftar.
  const [kegiatan, setKegiatan] = useState<string>(
    KEGIATAN_EKSTRAKURIKULER_CONTOH[0],
  );
  const [kegiatanBebas, setKegiatanBebas] = useState<string>("");
  const kegiatanEfektif = kegiatanBebas.trim() || kegiatan;

  // Daftar kegiatan terkelola (tabel ekstrakurikuler_kegiatan / contoh)
  const [daftarKegiatan, setDaftarKegiatan] = useState<
    KegiatanEkstrakurikuler[]
  >([]);
  const [galatKegiatan, setGalatKegiatan] = useState<string | null>(null);
  const [namaKegiatanBaru, setNamaKegiatanBaru] = useState("");
  const [pesanKegiatan, setPesanKegiatan] = useState<string | null>(null);
  const [sibukKegiatan, setSibukKegiatan] = useState(false);

  // Nilai milik santri terpilih
  const [harian, setHarian] = useState<NilaiHarianEkstrakurikuler[]>([]);
  const [ujian, setUjian] = useState<NilaiUjianEkstrakurikuler[]>([]);
  const [galatNilai, setGalatNilai] = useState<string | null>(null);
  const [nilaiUntuk, setNilaiUntuk] = useState<string | null>(null);
  const urutanMuatNilai = useRef(0);

  // Form nilai harian
  const [tanggalHarian, setTanggalHarian] = useState<string>(() =>
    tanggalHariIni(),
  );
  const [nilaiHarianInput, setNilaiHarianInput] = useState<string>("");
  const [pesanHarian, setPesanHarian] = useState<string | null>(null);
  const [simpanHarianBerjalan, setSimpanHarianBerjalan] = useState(false);
  const kunciNilai = useRef(false);

  // Form nilai ujian — semester dipilih langsung dari daftar semester
  const [semesterUjianId, setSemesterUjianId] = useState<string>("");
  const [nilaiUjianInput, setNilaiUjianInput] = useState<string>("");
  const [pesanUjian, setPesanUjian] = useState<string | null>(null);
  const [simpanUjianBerjalan, setSimpanUjianBerjalan] = useState(false);

  /* Muat daftar santri + semester + kegiatan sekali; juga target coba lagi. */
  const muatAwal = useCallback(async () => {
    setMuatSelesai(false);
    setGalatMuat(null);
    try {
      const [santriHasil, semesterHasil, profilLogin, kegiatanHasil] =
        await Promise.all([
          ambilDaftarSantri("pengajar_ekstrakurikuler"),
          ambilSemester(),
          ambilProfilLogin(),
          // Daftar kegiatan boleh gagal sendiri (mis. migrasi tabel
          // kegiatan belum dijalankan): halaman tetap jalan dengan
          // daftar cadangan + pesan ramahnya ditampilkan.
          ambilDaftarKegiatan().then(
            (hasil) => ({ hasil, galat: null as string | null }),
            (e: unknown) => ({
              hasil: null,
              galat:
                e instanceof Error
                  ? e.message
                  : "Gagal memuat daftar kegiatan.",
            }),
          ),
        ]);
      if (supabaseTerhubung() && (!profilLogin || santriHasil.sumberContoh || semesterHasil.sumberContoh)) {
        throw new Error("Profil atau sumber data Ekstrakurikuler belum terverifikasi. Coba lagi.");
      }
      setPeranMasuk(profilLogin?.peran ?? null);
      setSemuaPeranMasuk(profilLogin?.semuaPeran ?? []);
      setSemuaSantri(santriHasil.data);
      setDaftarSemester(semesterHasil.data);
      setSumberContoh(santriHasil.sumberContoh || semesterHasil.sumberContoh);
      setGalatKegiatan(kegiatanHasil.galat);
      if (kegiatanHasil.hasil) {
        setDaftarKegiatan(kegiatanHasil.hasil.data);
        // Pilihan kegiatan awal mengikuti daftar terkelola:
        // pertahankan pilihan lama bila masih aktif; bila tidak,
        // kegiatan aktif pertama.
        const aktif = kegiatanHasil.hasil.data.filter((k) => k.aktif);
        setKegiatan((lama) =>
          aktif.some((k) => k.nama === lama) ? lama : (aktif[0]?.nama ?? lama),
        );
      }
      // Santri TIDAK dipilih otomatis (pola diniyyah): pilihan awal
      // kosong agar nilai tidak berisiko masuk ke anak yang salah.
      // Semester bawaan form ujian: semester yang SEDANG BERJALAN
      // menurut tanggal hari ini; cadangan semester pertama; kosong
      // tetap kosong (pesan jelas di form — semester tidak dikarang).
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
        e instanceof Error ? e.message : "Gagal memuat data ekstrakurikuler.",
      );
    } finally {
      setMuatSelesai(true);
    }
  }, []);

  useEffect(() => {
    void muatAwal();
  }, [muatAwal]);

  const muatNilai = useCallback(async (id: string) => {
    const urutan = ++urutanMuatNilai.current;
    setNilaiUntuk(null);
    setGalatNilai(null);
    if (!id) {
      setHarian([]);
      setUjian([]);
      setGalatNilai(null);
      setNilaiUntuk("");
      return;
    }
    try {
      const [h, u] = await Promise.all([
        ambilNilaiHarianSantri(id),
        ambilNilaiUjianSantri(id),
      ]);
      if (urutan !== urutanMuatNilai.current) return;
      setHarian(h.data);
      setUjian(u.data);
      setGalatNilai(null);
    } catch (e: unknown) {
      if (urutan !== urutanMuatNilai.current) return;
      setHarian([]);
      setUjian([]);
      setGalatNilai(
        e instanceof Error ? e.message : "Gagal memuat nilai santri ini.",
      );
    } finally {
      if (urutan === urutanMuatNilai.current) setNilaiUntuk(id);
    }
  }, []);

  useEffect(() => {
    void muatNilai(santriId);
  }, [santriId, muatNilai]);

  /* Reset konteks (pola diniyyah): mengganti santri atau kegiatan
     mengosongkan nilai yang sedang diketik pada KEDUA form, agar
     angka untuk anak/kegiatan sebelumnya tidak terbawa tersimpan. */
  useEffect(() => {
    setNilaiHarianInput("");
    setNilaiUjianInput("");
    setPesanHarian(null);
    setPesanUjian(null);
  }, [santriId, kegiatanEfektif]);

  const santriTerpilih = useMemo(
    () => semuaSantri.find((s) => s.id === santriId) ?? null,
    [semuaSantri, santriId],
  );

  /* Database asli belum punya satu pun baris semester: nilai ujian
     belum bisa diisi sampai admin membuat semester. */
  const semesterBelumAda =
    muatSelesai && !sumberContoh && daftarSemester.length === 0;

  /* Mode pantauan admin: hanya mode Supabase dengan peran admin
     terkonfirmasi — formulir nilai disembunyikan, pemilih dan
     daftar nilai tetap tampil. */
  const pantauanAdmin =
    !sumberContoh &&
    peranMasuk !== null &&
    !bolehInputSemuaPeran(semuaPeranMasuk, "ekstrakurikuler");
  const tabAktif = tab ?? (pantauanAdmin ? "ringkasan" : "harian");
  const nilaiSiap = nilaiUntuk === santriId && !galatNilai;
  const sedangSimpanNilai = simpanHarianBerjalan || simpanUjianBerjalan;

  /* Nama kegiatan AKTIF dari daftar terkelola — sumber pilihan
     PilihCari. Bila daftar belum termuat/kosong, cadangan konstanta
     contoh agar halaman tetap berfungsi. */
  const namaKegiatanAktif = useMemo(() => {
    const aktif = daftarKegiatan.filter((k) => k.aktif).map((k) => k.nama);
    return aktif.length > 0 ? aktif : KEGIATAN_EKSTRAKURIKULER_CONTOH;
  }, [daftarKegiatan]);

  /* Tambah kegiatan hanya untuk admin & pengajar ekstrakurikuler
     (RLS tabel ekstrakurikuler_kegiatan menegakkan hal yang sama).
     Mode contoh: boleh, karena semua datanya fiktif. */
  const bolehKelolaKegiatan =
    sumberContoh ||
    semuaPeranMasuk.includes("admin") ||
    semuaPeranMasuk.includes("pengajar_ekstrakurikuler");

  /* Nilai yang SUDAH tercatat untuk konteks form saat ini: form
     menampilkan "Nilai saat ini: X" dan tombol berubah menjadi
     "Perbarui nilai" (upsert di lapisan data). */
  const nilaiHarianAda = useMemo(
    () =>
      harian.find(
        (n) => n.tanggal === tanggalHarian && n.kegiatan === kegiatanEfektif,
      ) ?? null,
    [harian, tanggalHarian, kegiatanEfektif],
  );
  const nilaiUjianAda = useMemo(
    () =>
      ujian.find(
        (u) =>
          u.semesterId === semesterUjianId && u.kegiatan === kegiatanEfektif,
      ) ?? null,
    [ujian, semesterUjianId, kegiatanEfektif],
  );

  async function tanganiSimpanHarian() {
    if (kunciNilai.current) return;
    setPesanHarian(null);
    const nilai = Number(nilaiHarianInput);
    if (!santriId) {
      setPesanHarian("Pilih santri dulu.");
      return;
    }
    if (!kegiatanEfektif) {
      setPesanHarian("Pilih atau ketik kegiatan dulu.");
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
    kunciNilai.current = true;
    setSimpanHarianBerjalan(true);
    try {
      const hasil = await simpanNilaiHarian({
        santriId,
        tanggal: tanggalHarian,
        kegiatan: kegiatanEfektif,
        nilai,
      });
      setPesanHarian(
        `Tersimpan: nilai harian ${kegiatanEfektif} untuk ${santriTerpilih?.nama ?? "santri terpilih"} tanggal ${hasil.data.tanggal} = ${formatNilai(hasil.data.nilai)}.` +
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
      kunciNilai.current = false;
      setSimpanHarianBerjalan(false);
    }
  }

  async function tanganiSimpanUjian() {
    if (kunciNilai.current) return;
    setPesanUjian(null);
    const nilai = Number(nilaiUjianInput);
    if (!santriId) {
      setPesanUjian("Pilih santri dulu.");
      return;
    }
    if (!kegiatanEfektif) {
      setPesanUjian("Pilih atau ketik kegiatan dulu.");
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
    kunciNilai.current = true;
    setSimpanUjianBerjalan(true);
    try {
      const hasil = await simpanNilaiUjian({
        santriId,
        semesterId: semesterUjianId,
        kegiatan: kegiatanEfektif,
        nilai,
      });
      setPesanUjian(
        `Tersimpan: nilai ujian ${hasil.data.semesterNama} (${LABEL_SEMESTER[hasil.data.jenisSemester]}) kegiatan ${kegiatanEfektif} untuk ${santriTerpilih?.nama ?? "santri terpilih"} = ${formatNilai(hasil.data.nilai)}.` +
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
      kunciNilai.current = false;
      setSimpanUjianBerjalan(false);
    }
  }

  async function tanganiTambahKegiatan() {
    setPesanKegiatan(null);
    setSibukKegiatan(true);
    try {
      const hasil = await tambahKegiatan(namaKegiatanBaru);
      setNamaKegiatanBaru("");
      setPesanKegiatan(
        `Kegiatan "${hasil.data.nama}" ditambahkan ke daftar.` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara di halaman ini.)"
            : ""),
      );
      // Muat ulang daftar dan langsung pilih kegiatan barunya.
      const daftar = await ambilDaftarKegiatan();
      setDaftarKegiatan(daftar.data);
      setGalatKegiatan(null);
      setKegiatan(hasil.data.nama);
      setKegiatanBebas("");
    } catch (e: unknown) {
      setPesanKegiatan(
        e instanceof Error ? e.message : "Gagal menambah kegiatan.",
      );
    } finally {
      setSibukKegiatan(false);
    }
  }

  // Daftar/pilihan awal belum tentu merupakan data akun yang sudah dimuat.
  if (galatMuat) return <KartuGalat pesan={galatMuat} onCobaLagi={() => void muatAwal()} />;
  if (!muatSelesai) return <PenandaMuat teks="Memuat Ekstrakurikuler…" />;

  return (
    <div className={styles.root}>
      {sumberContoh && <PenandaTahap teks="DATA CONTOH · FIKSI" />}
      <header className="master-modul-hero">
        <div>
          <h1 className="judul-halaman">Ekstrakurikuler</h1>
          <p className="subjudul">
            Nilai harian dan nilai ujian semester gasal dan genap per
            kegiatan ekstrakurikuler.
          </p>
        </div>
      </header>

      {galatKegiatan && (
        <p className="catatan-kaki" role="status">
          {galatKegiatan} Pilihan kegiatan di bawah sementara memakai
          daftar cadangan.
        </p>
      )}

      <nav aria-label="Bagian ekstrakurikuler" className={styles.tabs}>
        {DAFTAR_TAB.map((t) => (
          <Link key={t.kunci} href={`/ekstrakurikuler?tab=${t.kunci}`} aria-current={tabAktif === t.kunci ? "page" : undefined}>
            <Ikon nama={t.ikon} ukuran={20} /><span>{t.label}</span>
          </Link>
        ))}
      </nav>
      {!muatSelesai && !galatMuat ? <RangkaKartu /> : (
      <div className={styles.panel}>
        {/* ------------ Pilih santri & kegiatan ------------ */}
        <section className={`kartu diniyyah-bagian ${styles.card}`}>
          <h2>{tabAktif === "ringkasan" ? "Pilih santri" : "Santri & kegiatan"}</h2>
          <div className="formulir" style={{ maxWidth: "100%" }}>
            <label>
              Santri
              <PilihCari
                ariaLabel="Santri"
                nilai={santriId}
                disabled={sedangSimpanNilai}
                onUbah={setSantriId}
                placeholder={
                  semuaSantri.length === 0
                    ? "Belum ada santri"
                    : "Ketik nama atau NIS…"
                }
                opsi={[
                  {
                    nilai: "",
                    label:
                      semuaSantri.length === 0
                        ? "Belum ada santri"
                        : "Pilih santri…",
                  },
                  ...semuaSantri.map((s) => ({
                    nilai: s.id,
                    label: `${s.nama} — Kelas ${s.kelasTingkat}`,
                    cari: `${s.nis ?? ""} ${s.namaAyahWali} ${s.kelasNama}`,
                  })),
                ]}
              />
            </label>
            {tabAktif !== "ringkasan" && <>
            <label>
              Kegiatan
              <PilihCari
                ariaLabel="Kegiatan ekstrakurikuler"
                nilai={kegiatan}
                disabled={sedangSimpanNilai}
                onUbah={(nilai) => {
                  setKegiatan(nilai);
                  setKegiatanBebas("");
                }}
                placeholder="Ketik nama kegiatan…"
                opsi={namaKegiatanAktif.map((nama) => ({
                  nilai: nama,
                  label: nama,
                }))}
              />
            </label>
            <details className={styles.bulkDetails} open={kegiatanBebas.trim() ? true : undefined}>
              <summary>Kegiatan lain <Ikon nama="chevron-kanan" ukuran={16} /></summary>
              <label>
                Nama kegiatan belum terdaftar (opsional)
                <input
                  type="text"
                  disabled={sedangSimpanNilai}
                  value={kegiatanBebas}
                  onChange={(e) => setKegiatanBebas(e.target.value)}
                  placeholder="Mis. Robotik"
                />
                <small className={styles.meta}>Kosongkan untuk memakai kegiatan yang dipilih di atas.</small>
              </label>
            </details>
            </>}
          </div>
        </section>

        {/* ------------ Form nilai harian ------------ */}
        {tabAktif === "harian" && <section className={`kartu diniyyah-bagian ${styles.card}`}>
          <h2>Nilai harian</h2>
          <p>
            Satu nilai per tanggal dan kegiatan. Data pada tanggal yang
            sama akan diperbarui.
          </p>
          {pantauanAdmin ? (
            <p className="catatan-pantauan" role="note">
              {PESAN_PANTAUAN_EKSTRAKURIKULER}
            </p>
          ) : (
            <div className="formulir" style={{ maxWidth: "100%" }}>
              <div className={styles.gradeContext}>
                <span>Santri</span><strong>{santriTerpilih ? `${santriTerpilih.nama} · Kelas ${santriTerpilih.kelasTingkat}` : "Belum dipilih"}</strong>
                <span>Kegiatan</span><strong>{kegiatanEfektif || "Belum dipilih"}</strong>
              </div>
              <label>
                Tanggal
                <input
                  type="date"
                  value={tanggalHarian}
                  onChange={(e) => setTanggalHarian(e.target.value)}
                />
              </label>
              <label>
                Nilai (0–100)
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
              {santriId && !nilaiSiap && (galatNilai ? <KartuGalat pesan={galatNilai} onCobaLagi={() => void muatNilai(santriId)} /> : <p className={styles.meta} role="status">Memuat nilai tersimpan…</p>)}
              {nilaiSiap && nilaiHarianAda && (
                <p
                  className="catatan-kaki"
                  style={{ margin: 0 }}
                  aria-live="polite"
                >
                  Nilai saat ini:{" "}
                  <strong>{formatNilai(nilaiHarianAda.nilai)}</strong> —
                  sudah ada nilai {kegiatanEfektif} untuk tanggal{" "}
                  {tanggalHarian}; menyimpan akan memperbaruinya.
                </p>
              )}
              <button
                type="button"
                className="tombol"
                onClick={tanganiSimpanHarian}
                disabled={sedangSimpanNilai || !santriId || !nilaiSiap}
              >
                {simpanHarianBerjalan && <Putaran />}{" "}
                {simpanHarianBerjalan
                  ? "Menyimpan…"
                  : nilaiHarianAda
                    ? "Perbarui nilai"
                    : "Simpan nilai harian"}
              </button>
            </div>
          )}
          {pesanHarian && (
              <p className={styles.gradeFeedback} data-error={!pesanHarian.startsWith("Tersimpan:")} role={pesanHarian.startsWith("Tersimpan:") ? "status" : "alert"}>
              {pesanHarian}
            </p>
          )}
        </section>}

        {/* ------------ Form nilai ujian ------------ */}
        {tabAktif === "ujian" && <section className={`kartu diniyyah-bagian ${styles.card}`}>
          <h2>Nilai ujian semester</h2>
          <p>
            Nilai ujian per kegiatan untuk semester gasal atau genap
            {santriTerpilih ? ` — santri: ${santriTerpilih.nama}` : ""}.
          </p>
          {semesterBelumAda && (
            <p>
              <strong>Belum ada data semester.</strong> Semester
              gasal/genap harus dibuat oleh admin terlebih dahulu —
              selama belum ada, nilai ujian belum bisa diisi. Nilai
              harian di atas tetap bisa diisi seperti biasa.
            </p>
          )}
          {pantauanAdmin ? (
            <p className="catatan-pantauan" role="note">
              {PESAN_PANTAUAN_EKSTRAKURIKULER}
            </p>
          ) : (
            <div className="formulir" style={{ maxWidth: "100%" }}>
              <div className={styles.gradeContext}>
                <span>Santri</span><strong>{santriTerpilih ? `${santriTerpilih.nama} · Kelas ${santriTerpilih.kelasTingkat}` : "Belum dipilih"}</strong>
                <span>Kegiatan</span><strong>{kegiatanEfektif || "Belum dipilih"}</strong>
              </div>
              <label>
                Semester
                <PilihCari
                  ariaLabel="Semester"
                  disabled={daftarSemester.length === 0}
                  nilai={semesterUjianId}
                  onUbah={setSemesterUjianId}
                  placeholder={
                    daftarSemester.length === 0
                      ? "Belum ada semester"
                      : "Ketik nama semester…"
                  }
                  opsi={daftarSemester.map((s) => ({
                    nilai: s.id,
                    label: `${s.nama} — ${s.tahunAjaran} (${LABEL_SEMESTER[s.jenis]})`,
                  }))}
                />
              </label>
              <label>
                Nilai (0–100)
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
              {santriId && !nilaiSiap && (galatNilai ? <KartuGalat pesan={galatNilai} onCobaLagi={() => void muatNilai(santriId)} /> : <p className={styles.meta} role="status">Memuat nilai tersimpan…</p>)}
              {nilaiSiap && nilaiUjianAda && (
                <p
                  className="catatan-kaki"
                  style={{ margin: 0 }}
                  aria-live="polite"
                >
                  Nilai saat ini:{" "}
                  <strong>{formatNilai(nilaiUjianAda.nilai)}</strong> —
                  sudah ada nilai ujian {kegiatanEfektif} untuk semester
                  ini ({nilaiUjianAda.semesterNama}); menyimpan akan
                  memperbaruinya.
                </p>
              )}
              <button
                type="button"
                className="tombol"
                onClick={tanganiSimpanUjian}
                disabled={sedangSimpanNilai || !santriId || !semesterUjianId || !nilaiSiap}
              >
                {simpanUjianBerjalan && <Putaran />}{" "}
                {simpanUjianBerjalan
                  ? "Menyimpan…"
                  : nilaiUjianAda
                    ? "Perbarui nilai"
                    : "Simpan nilai ujian"}
              </button>
            </div>
          )}
          {pesanUjian && (
              <p className={styles.gradeFeedback} data-error={!pesanUjian.startsWith("Tersimpan:")} role={pesanUjian.startsWith("Tersimpan:") ? "status" : "alert"}>
              {pesanUjian}
            </p>
          )}
        </section>}

        {/* ------------ Daftar nilai santri terpilih ------------ */}
        {tabAktif === "ringkasan" && <section className={`kartu diniyyah-bagian ${styles.card}`}>
          <h2>
            {santriTerpilih
              ? `Nilai ${santriTerpilih.nama}`
              : "Daftar nilai"}
          </h2>
          {pantauanAdmin && <p className="catatan-pantauan" role="note">{PESAN_PANTAUAN_EKSTRAKURIKULER}</p>}
          {!santriTerpilih ? (
            <div className={styles.empty}><Ikon nama="santri" ukuran={26} /><strong>Pilih santri</strong><p>Daftar nilai seluruh kegiatan akan muncul setelah santri dipilih.</p></div>
          ) : nilaiUntuk !== santriId ? <RangkaKartu /> : galatNilai ? <KartuGalat pesan={galatNilai} onCobaLagi={() => void muatNilai(santriId)} /> : (
            <>
              <h3 className="diniyyah-subbagian">Nilai harian terakhir</h3>
              {harian.length === 0 ? (
                <p>Belum ada nilai harian untuk santri ini.</p>
              ) : (
                <div style={{ display: "grid", gap: 6 }}>
                  {harian.slice(0, 20).map((n) => (
                    <div
                      key={n.id}
                      className={styles.gradeHistoryRow}
                    >
                      <span>
                        <strong>{n.kegiatan}</strong>
                        <small className={styles.meta}>{n.tanggal}{n.pengisiNama ? ` · ${n.pengisiNama}` : ""}</small>
                      </span>
                      <strong className={styles.gradeValue}>
                        {formatNilai(n.nilai)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}

              <h3 className="diniyyah-subbagian">Nilai ujian</h3>
              {ujian.length === 0 ? (
                <p>Belum ada nilai ujian untuk santri ini.</p>
              ) : (
                <div style={{ display: "grid", gap: 6 }}>
                  {ujian.map((u) => (
                    <div
                      key={u.id}
                      className={styles.gradeHistoryRow}
                    >
                      <span>
                        <strong>{u.kegiatan}</strong>
                        <small className={styles.meta}>{u.semesterNama} · {LABEL_SEMESTER[u.jenisSemester]}{u.pengisiNama ? ` · ${u.pengisiNama}` : ""}</small>
                      </span>
                      <strong className={styles.gradeValue}>
                        {formatNilai(u.nilai)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>}
      </div>)}

      {tabAktif === "ringkasan" && santriTerpilih && nilaiSiap && (
        <TombolLaporan laporan={{
          judul: `Nilai ekstrakurikuler ${santriTerpilih.nama}`,
          cakupan: `${santriTerpilih.kelasNama} · seluruh kegiatan`,
          bagian: [],
          contoh: sumberContoh,
        }} muat={async () => {
          const [h, u] = await Promise.all([ambilNilaiHarianSantri(santriTerpilih.id), ambilNilaiUjianSantri(santriTerpilih.id)]);
          return {
            judul: `Nilai ekstrakurikuler ${santriTerpilih.nama}`,
            cakupan: `${santriTerpilih.kelasNama} · seluruh kegiatan`,
            contoh: h.sumberContoh || u.sumberContoh,
            bagian: [
              bagian("Nilai harian", ["Santri", "Kelas", "Tanggal", "Kegiatan", "Nilai", "Pengisi"],
                h.data.filter(n => n.santriId === santriTerpilih.id).map(n => [santriTerpilih.nama, santriTerpilih.kelasNama, n.tanggal, n.kegiatan, n.nilai, n.pengisiNama])),
              bagian("Nilai ujian", ["Santri", "Kelas", "Semester", "Jenis semester", "Kegiatan", "Nilai", "Pengisi"],
                u.data.filter(n => n.santriId === santriTerpilih.id).map(n => [santriTerpilih.nama, santriTerpilih.kelasNama, n.semesterNama, LABEL_SEMESTER[n.jenisSemester], n.kegiatan, n.nilai, n.pengisiNama])),
            ],
          };
        }} />
      )}

      {/* Tambah kegiatan — hanya admin & pengajar ekstrakurikuler
          (mode contoh: boleh, datanya fiktif). Terlipat agar kartu
          kerja harian tetap ringkas, pola "Kelola mata pelajaran". */}
      {bolehKelolaKegiatan && (
        <details className={`rincian ${styles.manageDetails}`}>
          <summary>Kelola kegiatan</summary>
          <div>
            {daftarKegiatan.length > 0 ? (
              <div style={{ display: "grid", gap: 8 }}>
                {daftarKegiatan.map((k) => (
                  <div
                    key={k.id}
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
                    <strong>{k.nama}</strong>
                    <span
                      style={{ color: "var(--teks-redup)", fontSize: 12 }}
                    >
                      {k.aktif ? "aktif" : "nonaktif"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0 }}>
                Belum ada kegiatan terdaftar — tambahkan yang pertama di
                bawah ini.
              </p>
            )}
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
                value={namaKegiatanBaru}
                onChange={(e) => setNamaKegiatanBaru(e.target.value)}
                placeholder="Nama kegiatan baru, mis. Robotik"
                aria-label="Nama kegiatan baru"
                className="masukan"
                style={{ minHeight: 44, flex: "1 1 200px" }}
              />
              <button
                type="button"
                className="tombol"
                onClick={() => void tanganiTambahKegiatan()}
                disabled={sibukKegiatan || !namaKegiatanBaru.trim()}
              >
                {sibukKegiatan && <Putaran />} Tambah kegiatan
              </button>
            </div>
            {pesanKegiatan && (
              <p
                className="catatan-kaki"
                role="status"
                style={{ marginTop: 10 }}
              >
                {pesanKegiatan}
              </p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
