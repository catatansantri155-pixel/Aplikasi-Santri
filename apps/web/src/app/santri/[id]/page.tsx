"use client";
import TombolLaporan from "@/components/TombolLaporan";
import { daftarSantriLaporan, kehadiranLaporan, setoranLaporan, ujianHifzhLaporan, nilaiHarianLaporan, nilaiUjianLaporan, ringkasanMapelLaporan, catatanLaporan } from "@/lib/laporan-bagian";

import { RangkaKartu, RangkaDaftar } from "@/components/Muat";

/**
 * Halaman Detail Santri — Jalur C (kerangka + Kehadiran), Jalur F
 * (Hifzh, Diniyyah, Catatan), Tahap 2.
 * Kerangka tab: Kehadiran | Hifzh | Diniyyah | Catatan.
 * - Tab Kehadiran (Jalur C): riwayat + ringkasan status santri ini.
 * - Tab Hifzh (Jalur F): riwayat setoran Buku Hafalan + hasil tes
 *   semester ringkas, dibaca dari src/lib/data/hifzh.ts.
 * - Tab Diniyyah: ringkasan nilai per mapel santri ini dari
 *   src/lib/data/diniyyah.ts (nilai harian + ujian gasal/genap +
 *   rata-rata gabungan). Daftar mapel kini dikelola dari aplikasi
 *   (tabel diniyyah_mapel; kelola di modul Diniyyah oleh admin &
 *   pengajar diniyyah); rata-rata masih RUMUS SEMENTARA dan ditandai
 *   apa adanya di UI, mengikuti modul Diniyyah.
 * - Gerbang tab per peran (perintah user 21 Nov 2026): tab Hifzh
 *   hanya tampil untuk peran yang berhak atas data hifzh, tab
 *   Diniyyah hanya untuk peran diniyyah, dan riwayat Kehadiran
 *   disaring ke jenis sesi milik peran yang masuk — mengikuti
 *   daftarSesiUntukPeran di src/lib/akses.ts. Admin, musyrif, dan
 *   wali tetap melihat semua seperti semula; bila peran belum bisa
 *   dipastikan (mode contoh / profil belum terbaca) semua tab tampil
 *   seperti perilaku lama.
 * - Tab Catatan: daftar catatan santri ini dari
 *   src/lib/data/catatan.ts (ambilCatatanSantri).
 * Data dibaca lewat lapisan data (src/lib/data/); selama env Supabase
 * belum terisi, yang tampil adalah DATA CONTOH FIKSI.
 */
import {
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import gaya from "../santri.module.css";
import AvatarInisial from "@/components/AvatarInisial";
import PenandaTahap from "@/components/PenandaTahap";
import {
  Ikon,
  LingkaranIkon,
  type NamaIkon,
  type WarnaTint,
} from "@/components/Ikon";
import { ambilDetailSantri, type Santri } from "@/lib/data/santri";
import {
  ambilJadwalSesi,
  ambilLogRevisiSantri,
  ambilRiwayatKehadiranSantri,
  LABEL_SESI,
  LABEL_STATUS,
  STATUS_KEHADIRAN,
  type BarisKehadiran,
  type JadwalSesi,
  type LogRevisi,
  type StatusKehadiran,
} from "@/lib/data/kehadiran";
import {
  ambilSetoranSantri,
  ambilUjianSemester,
  type BarisUjianHifzh,
  type SetoranHifzh,
} from "@/lib/data/hifzh";
import {
  LABEL_HASIL_UJIAN,
  LABEL_NILAI_SETORAN,
  LABEL_JENIS_SETORAN,
  type JenisSetoran,
  type HasilUjian,
  type NilaiSetoran,
} from "@/lib/hifzh";
import {
  ambilDaftarMapel,
  ambilNilaiHarianSantri,
  ambilNilaiUjianSantri,
  CATATAN_RUMUS_SEMENTARA,
  formatNilai,
  hitungRingkasanMapel,
  MAPEL_DINIYYAH_CONTOH,
  type NilaiHarian,
  type NilaiUjian,
} from "@/lib/data/diniyyah";
import { ambilProfilLogin } from "@/lib/sesi";
import { sesiBolehDilihat } from "@/lib/akses";
import type { Peran } from "@/lib/peran";
import {
  ambilCatatanSantri,
  LABEL_KATEGORI as LABEL_KATEGORI_CATATAN,
  type CatatanMusyrif,
  type KategoriCatatan,
} from "@/lib/data/catatan";

type KunciTab = "kehadiran" | "hifzh" | "diniyyah" | "catatan";

const JENIS_RINGKAS: Record<JenisSetoran, string> = {
  BC: "BC · Membaca",
  BR: "BR · Hafalan baru",
  TS: "TS · Tes hafalan baru",
  LM: "LM · Hafalan lama",
};

const TAB: { kunci: KunciTab; label: string }[] = [
  { kunci: "kehadiran", label: "Kehadiran" },
  { kunci: "hifzh", label: "Hifzh" },
  { kunci: "diniyyah", label: "Diniyyah" },
  { kunci: "catatan", label: "Catatan" },
];

/** Lencana status kehadiran — kelas bersama .lencana di globals.css. */
function LencanaStatus({ status }: { status: StatusKehadiran }) {
  return (
    <span className={`lencana lencana--${status} ${gaya.badge}`}>{LABEL_STATUS[status]}</span>
  );
}

function formatTanggal(iso: string): string {
  const tanggal = new Date(`${iso}T00:00:00`);
  return tanggal.toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/* ------------------------------------------------------------------ */
/* Lencana nilai & hasil hifzh (pola warna sama dengan halaman Hifzh)   */
/* ------------------------------------------------------------------ */

function LencanaNilai({ nilai }: { nilai: NilaiSetoran }) {
  return (
    <span
      className={`lencana ${gaya.badge} ${
        nilai === "L" ? "lencana--l" : "lencana--u"
      }`}
    >
      {nilai} · {LABEL_NILAI_SETORAN[nilai]}
    </span>
  );
}

/** Lencana hasil ujian — kelas .lencana--hasil-* (M emas → G merah). */
function LencanaHasil({ hasil }: { hasil: HasilUjian }) {
  return (
    <span
      className={`lencana ${gaya.badge} lencana--hasil-${hasil.toLowerCase()}`}
    >
      {hasil} · {LABEL_HASIL_UJIAN[hasil]}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Tab Catatan & Diniyyah — tampilan                                    */
/*                                                                      */
/* Data kedua tab dibaca dari lapisan data (src/lib/data/catatan.ts    */
/* dan src/lib/data/diniyyah.ts) yang bercabang contoh/Supabase        */
/* sendiri; halaman ini TIDAK menyimpan data contoh lokal apa pun.     */
/* ------------------------------------------------------------------ */

/** Ikon & warna tint per kategori catatan (Panduan Desain). */
const IKON_KATEGORI_CATATAN: Record<
  KategoriCatatan,
  { ikon: NamaIkon; warna: WarnaTint }
> = {
  akhlaq: { ikon: "hati", warna: "merah" },
  adab: { ikon: "bintang", warna: "kuning" },
  ibadah_shalat: { ikon: "bulan", warna: "biru" },
  lainnya: { ikon: "lapisan", warna: "hijau" },
};

/** Informasi metodologi tetap tersedia tanpa memenuhi layar pertama. */
function Bantuan({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <details className={gaya.help}>
      <summary>{judul}<Ikon nama="chevron-kanan" ukuran={16} /></summary>
      <div className={gaya.meta}>{children}</div>
    </details>
  );
}

function Kembali() {
  return <Link href="/santri" className={gaya.back}><Ikon nama="panah-kiri" ukuran={19} />Daftar santri</Link>;
}

export default function HalamanDetailSantri({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [santri, setSantri] = useState<Santri | null>(null);
  const [riwayat, setRiwayat] = useState<BarisKehadiran[]>([]);
  const [logRevisi, setLogRevisi] = useState<LogRevisi[]>([]);
  const [setoran, setSetoran] = useState<SetoranHifzh[]>([]);
  const [ujian, setUjian] = useState<BarisUjianHifzh[]>([]);
  const [jadwalDiniyyah, setJadwalDiniyyah] = useState<JadwalSesi[]>([]);
  const [harianDiniyyah, setHarianDiniyyah] = useState<NilaiHarian[]>([]);
  const [ujianDiniyyah, setUjianDiniyyah] = useState<NilaiUjian[]>([]);
  const [catatan, setCatatan] = useState<CatatanMusyrif[]>([]);
  /** Peran akun yang masuk (null = belum bisa dipastikan: mode
      contoh atau profil belum terbaca → semua tab tampil seperti
      perilaku lama). Dipakai gerbang tab Hifzh/Diniyyah per peran. */
  const [peranSaya, setPeranSaya] = useState<Peran | null>(null);
  /** Nama mapel aktif dari sumber terkelola (tabel diniyyah_mapel);
      kosong = pakai daftar contoh sebagai cadangan. */
  const [namaMapel, setNamaMapel] = useState<string[]>([]);
  /** Batas riwayat setoran yang dimuat (50 → 100 → 200, audit Fase 1). */
  const [batasSetoran, setBatasSetoran] = useState(50);
  const [memuatSetoran, setMemuatSetoran] = useState(true);
  const [galatSetoran, setGalatSetoran] = useState<string | null>(null);
  const [sumberSetoranContoh, setSumberSetoranContoh] = useState(false);
  const [sumberUjianContoh, setSumberUjianContoh] = useState(false);
  const sumberHifzhContoh = sumberSetoranContoh || sumberUjianContoh;
  const [sumberContoh, setSumberContoh] = useState(false);
  const [tabAktif, setTabAktif] = useState<KunciTab>("kehadiran");
  const [filterStatus, setFilterStatus] = useState<StatusKehadiran | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat(null);
    try {
      const [
        detail,
        riwayatHasil,
        logHasil,
        ujianHasil,
        jadwalHasil,
        harianHasil,
        ujianDiniyyahHasil,
        catatanHasil,
        profilLogin,
        mapelHasil,
      ] = await Promise.all([
        ambilDetailSantri(id),
        ambilRiwayatKehadiranSantri(id),
        ambilLogRevisiSantri(id),
        ambilUjianSemester(id),
        ambilJadwalSesi("diniyyah"),
        // Tab Diniyyah & Catatan: dari lapisan datanya masing-masing
        // (bercabang contoh/Supabase di dalamnya), BUKAN data lokal.
        ambilNilaiHarianSantri(id),
        ambilNilaiUjianSantri(id),
        ambilCatatanSantri(id),
        // Peran untuk gerbang tab; kegagalan membaca profil tidak
        // boleh menggagalkan pemuatan halaman (peran = belum pasti).
        ambilProfilLogin().catch(() => null),
        ambilDaftarMapel().catch(() => null),
      ]);
      setPeranSaya(profilLogin?.peran ?? null);
      setNamaMapel(
        (mapelHasil?.data ?? []).filter((m) => m.aktif).map((m) => m.nama),
      );
      setSantri(detail.data);
      setRiwayat(riwayatHasil.data);
      setLogRevisi(logHasil.data);
      setUjian(ujianHasil.data);
      setSumberUjianContoh(ujianHasil.sumber === "contoh");
      setJadwalDiniyyah(jadwalHasil.data);
      setHarianDiniyyah(harianHasil.data);
      setUjianDiniyyah(ujianDiniyyahHasil.data);
      setCatatan(catatanHasil.data);
      setSumberContoh(
        detail.sumberContoh ||
          riwayatHasil.sumberContoh ||
          logHasil.sumberContoh ||
          harianHasil.sumberContoh ||
          ujianDiniyyahHasil.sumberContoh ||
          catatanHasil.sumberContoh,
      );
    } catch (e: unknown) {
      setGalat(e instanceof Error ? e.message : "Gagal memuat detail santri.");
    } finally {
      setMemuat(false);
    }
  }, [id]);

  useEffect(() => {
    void muat();
  }, [muat]);

  /* Riwayat setoran KHUSUS santri ini (audit Fase 1): diambil dengan
     kueri per santri dari lapisan data, bukan lagi potongan 50 setoran
     terakhir lintas santri yang disaring di halaman — setoran anak
     bisa tidak muncul pada pola lama. Batas dapat dinaikkan pengguna
     lewat tombol "Muat lebih banyak" (50 → 100 → 200). */
  const muatSetoran = useCallback(
    async (batas: number) => {
      setMemuatSetoran(true);
      setGalatSetoran(null);
      try {
        const hasil = await ambilSetoranSantri(id, batas);
        setSetoran(hasil.data);
        setSumberSetoranContoh(hasil.sumber === "contoh");
      } catch (error: unknown) {
        setSetoran([]);
        setGalatSetoran(error instanceof Error ? error.message : "Gagal memuat setoran.");
      } finally {
        setMemuatSetoran(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void muatSetoran(batasSetoran);
  }, [muatSetoran, batasSetoran]);

  /* Gerbang per peran (21 Nov 2026): tab & data hifzh hanya untuk
     peran berhak hifzh, diniyyah hanya untuk peran diniyyah.
     Peran belum pasti (null — mode contoh / profil belum terbaca)
     mempertahankan perilaku lama: semua tampil. */
  const peranDiketahui = peranSaya !== null;
  const lihatHifzh =
    !peranDiketahui || sesiBolehDilihat(peranSaya, "hifzh");
  const lihatDiniyyah =
    !peranDiketahui || sesiBolehDilihat(peranSaya, "diniyyah");
  const tabTerlihat = TAB.filter(
    (t) =>
      t.kunci === "kehadiran" ||
      t.kunci === "catatan" ||
      (t.kunci === "hifzh" ? lihatHifzh : lihatDiniyyah),
  );
  const tabEfektif: KunciTab = tabTerlihat.some((t) => t.kunci === tabAktif)
    ? tabAktif
    : "kehadiran";
  /** Riwayat kehadiran tersaring ke jenis sesi milik peran ini. */
  const riwayatTerlihat = useMemo(
    () =>
      riwayat.filter(
        (b) => !peranDiketahui || sesiBolehDilihat(peranSaya, b.sesiJenis),
      ),
    [riwayat, peranDiketahui, peranSaya],
  );

  const ringkasan = useMemo(() => {
    const hitung: Record<StatusKehadiran, number> = {
      hadir: 0,
      sakit: 0,
      izin: 0,
      alpa: 0,
      telat: 0,
    };
    for (const b of riwayatTerlihat) hitung[b.status] += 1;
    return hitung;
  }, [riwayatTerlihat]);

  const ringkasanDiniyyah = useMemo(
    () =>
      hitungRingkasanMapel(
        harianDiniyyah,
        ujianDiniyyah,
        namaMapel.length > 0 ? namaMapel : MAPEL_DINIYYAH_CONTOH,
      ),
    [harianDiniyyah, ujianDiniyyah, namaMapel],
  );

  const logPerBaris = useMemo(() => {
    const peta = new Map<string, LogRevisi[]>();
    for (const l of logRevisi) {
      const ada = peta.get(l.kehadiranId) ?? [];
      ada.push(l);
      peta.set(l.kehadiranId, ada);
    }
    return peta;
  }, [logRevisi]);

  const riwayatTampil = filterStatus
    ? riwayatTerlihat.filter((b) => b.status === filterStatus)
    : riwayatTerlihat;

  if (memuat) {
    return (
      <div className={gaya.root} role="status" aria-label="Memuat detail santri">
        <RangkaKartu />
        <RangkaDaftar jumlah={4} />
      </div>
    );
  }

  if (galat || !santri) {
    return (
      <div className={gaya.root}>
        {sumberContoh && <PenandaTahap teks="DATA CONTOH · FIKSI — env Supabase belum terisi" />}
        <Kembali />
        <section className={gaya.empty} role={galat ? "alert" : undefined}>
          <Ikon nama={galat ? "peringatan" : "santri"} ukuran={30} />
          <h2>{galat ? "Data belum bisa dimuat" : "Santri tidak ditemukan"}</h2>
          <p className={gaya.meta}>{galat ?? "Santri tidak tersedia atau akun Anda tidak berhak melihatnya."}</p>
          {galat && <button className={gaya.secondary} type="button" onClick={() => void muat()}>Coba lagi</button>}
          <Link className={gaya.secondary} href="/santri">Kembali ke daftar santri</Link>
        </section>
      </div>
    );
  }

  /* Kartu ringkas kepala halaman — kartu setoran hanya tampil bila
     peran berhak data hifzh, kartu rata-rata hanya bila berhak
     diniyyah; kartu kehadiran mengikuti riwayat yang tersaring. */
  const kartuRingkas: { label: string; nilai: string }[] = [
    ...(lihatHifzh
      ? [{ label: "Setoran dimuat", nilai: memuatSetoran || galatSetoran ? "—" : String(setoran.length) }]
      : []),
    {
      label: "Kehadiran",
      nilai:
        riwayatTerlihat.length > 0
          ? `${Math.round(((ringkasan.hadir + ringkasan.telat) / riwayatTerlihat.length) * 100)}%`
          : "—",
    },
    ...(lihatDiniyyah
      ? [
          {
            label: "Rata-rata diniyyah",
            nilai: (() => {
              const gabungan = ringkasanDiniyyah
                .map((r) => r.rataGabungan)
                .filter((x): x is number => x !== null);
              if (gabungan.length === 0) return "—";
              const rata =
                gabungan.reduce((a, b) => a + b, 0) / gabungan.length;
              return rata.toLocaleString("id-ID", {
                maximumFractionDigits: 1,
              });
            })(),
          },
        ]
      : []),
  ];

  return (
    <div className={gaya.root}>
      {sumberContoh && <PenandaTahap teks="DATA CONTOH · FIKSI — env Supabase belum terisi" />}
      <Kembali />
      <div className={gaya.profileShell}>
        <header className={gaya.profile}>
          <AvatarInisial nama={santri.nama} ukuran="besar" />
          <div className={gaya.profileInfo}>
            <h1 className={gaya.name}>{santri.nama}</h1>
            <div className={gaya.profileMeta}>
              <span className={gaya.classBadge}>{santri.kelasNama}</span>
              {santri.nis && <span>NIS {santri.nis}</span>}
              {!santri.statusAktif && <span className={`lencana lencana--netral ${gaya.badge}`}>Nonaktif</span>}
            </div>
            <p className={gaya.meta}>Ayah/Wali: {santri.namaAyahWali}</p>
          </div>
        </header>

        <dl className={gaya.metrics} aria-label="Ringkasan perkembangan santri">
          {kartuRingkas.map((k) => (
            <div key={k.label} className={gaya.metric}>
              <dt className={gaya.metricLabel}>{k.label}</dt>
              <dd className={gaya.metricValue}>{k.nilai}</dd>
            </div>
          ))}
        </dl>
      </div>

      <TombolLaporan
        laporan={{
          judul: "Perkembangan " + santri.nama,
          cakupan: santri.kelasNama + " · seluruh bagian yang diizinkan",
          bagian: [],
        }}
        muat={async () => {
          if (santri.id !== id) throw Error("Muat ulang detail santri.");
          if (!sumberContoh && (await ambilProfilLogin())?.peran !== peranSaya)
            throw Error("Sesi akun berubah. Muat ulang detail santri.");
          const [h, z, u, n, t, c] = await Promise.all([
            ambilRiwayatKehadiranSantri(id, true),
            lihatHifzh ? ambilSetoranSantri(id, null) : null,
            lihatHifzh ? ambilUjianSemester(id) : null,
            lihatDiniyyah ? ambilNilaiHarianSantri(id) : null,
            lihatDiniyyah ? ambilNilaiUjianSantri(id) : null,
            ambilCatatanSantri(id),
          ]);
          const bagian = [
            daftarSantriLaporan([santri]),
            kehadiranLaporan(h.data.filter(b => b.santriId === id &&
              (!peranSaya || sesiBolehDilihat(peranSaya, b.sesiJenis))), [santri]),
            ...(z && u ? [
              setoranLaporan(z.data.filter(b => b.santriId === id), [santri]),
              ujianHifzhLaporan(u.data.filter(b => b.santriId === id), [santri]),
            ] : []),
            ...(n && t ? [
              nilaiHarianLaporan(n.data.filter(b => b.santriId === id), [santri]),
              nilaiUjianLaporan(t.data.filter(b => b.santriId === id), [santri]),
              ringkasanMapelLaporan(hitungRingkasanMapel(
                n.data.filter(b => b.santriId === id), t.data.filter(b => b.santriId === id), namaMapel,
              ), santri),
            ] : []),
            catatanLaporan(c.data.filter(b => b.santriId === id), [santri]),
          ];
          if (bagian.reduce((jumlah, b) => jumlah + b.baris.length, 0) > 5000)
            throw Error("Laporan melebihi 5.000 baris. Pilih periode di Laporan → Unduh data.");
          return {
            judul: "Perkembangan " + santri.nama,
            cakupan: santri.kelasNama + " · seluruh riwayat yang diizinkan",
            contoh: sumberContoh || sumberHifzhContoh || h.sumberContoh || c.sumberContoh,
            catatan: "Tes hifzh semester aktif. Rata-rata diniyyah menggunakan rumus sementara.",
            bagian,
          };
        }}
        nonaktif={(!peranDiketahui && !sumberContoh) || santri.id !== id}
      />
      <div role="tablist" aria-label="Bagian data santri" className={gaya.tabs}>
        {tabTerlihat.map((t, i) => {
          const aktifTab = tabEfektif === t.kunci;
          return (
            <button key={t.kunci} type="button" role="tab" id={`tab-${t.kunci}`}
              aria-controls={`panel-${t.kunci}`} aria-selected={aktifTab}
              tabIndex={aktifTab ? 0 : -1}
              onClick={() => setTabAktif(t.kunci)}
              onKeyDown={(e) => {
                let berikut: number;
                if (e.key === "ArrowRight") berikut = (i + 1) % tabTerlihat.length;
                else if (e.key === "ArrowLeft") berikut = (i - 1 + tabTerlihat.length) % tabTerlihat.length;
                else if (e.key === "Home") berikut = 0;
                else if (e.key === "End") berikut = tabTerlihat.length - 1;
                else return;
                e.preventDefault();
                const tujuan = tabTerlihat[berikut].kunci;
                setTabAktif(tujuan);
                e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#tab-${tujuan}`)?.focus();
              }}>
              <Ikon nama={t.kunci} ukuran={20} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Semua aria-controls menunjuk panel yang ada; hanya panel aktif dan
          diizinkan dirender dengan data. Tidak membuka tab yang dibatasi. */}
      {tabTerlihat.filter((t) => t.kunci !== tabEfektif).map((t) => (
        <div className={gaya.panel} key={t.kunci} id={`panel-${t.kunci}`}
          role="tabpanel" aria-labelledby={`tab-${t.kunci}`} hidden />
      ))}
      <div key={tabEfektif} className={gaya.panel} role="tabpanel" id={`panel-${tabEfektif}`} aria-labelledby={`tab-${tabEfektif}`} tabIndex={0}>
        {tabEfektif === "kehadiran" && (
          <>
            <section className={gaya.card}>
              <div className={gaya.cardHead}>
                <h2>Ringkasan kehadiran</h2>
                <span className={gaya.meta}>{riwayatTerlihat.length} sesi tercatat</span>
              </div>
              <div className={gaya.statusGrid} role="group" aria-label="Saring riwayat berdasarkan status">
                {STATUS_KEHADIRAN.map((s) => (
                  <button key={s} type="button" className={`lencana--${s} ${gaya.statusButton}`}
                    aria-pressed={filterStatus === s} aria-label={`${LABEL_STATUS[s]}: ${ringkasan[s]} sesi`}
                    onClick={() => setFilterStatus((lama) => lama === s ? null : s)}>
                    <strong>{ringkasan[s]}</strong><span>{LABEL_STATUS[s]}</span>
                  </button>
                ))}
              </div>
              <p className={gaya.meta}>
                {lihatHifzh && lihatDiniyyah ? "Sesi hifzh & diniyyah" : lihatHifzh ? "Sesi hifzh" : "Sesi diniyyah"}. Kehadiran mencakup Hadir + Telat. Rekap pekanan dan semesteran tersedia di modul Rekap.
              </p>
            </section>
            <section className={gaya.card}>
              <div className={gaya.cardHead}>
                <h2>Riwayat kehadiran</h2>
                {filterStatus && <button className={gaya.textAction} type="button" onClick={() => setFilterStatus(null)}>Lihat semua</button>}
              </div>
              {filterStatus && <p className={gaya.meta} role="status">{LABEL_STATUS[filterStatus]} · {riwayatTampil.length} sesi</p>}
              {riwayatTampil.length === 0 ? (
                <p className={gaya.meta}>{filterStatus ? "Tidak ada riwayat dengan status ini." : "Belum ada catatan kehadiran untuk santri ini."}</p>
              ) : (
                <ul className={gaya.records}>
                  {riwayatTampil.map((b) => (
                    <li key={b.id} className={gaya.record}>
                      <div className={gaya.recordHead}>
                        <div className={gaya.recordInfo}>
                          <time className={gaya.rowTitle} dateTime={b.tanggal}>{formatTanggal(b.tanggal)}</time>
                          <span className={gaya.meta}>{LABEL_SESI[b.sesiJenis]} · {b.jamLabel}</span>
                          {b.pengisiNama && <span className={gaya.meta}>Diisi {b.pengisiNama}</span>}
                        </div>
                        <LencanaStatus status={b.status} />
                      </div>
                      {(logPerBaris.get(b.id) ?? []).map((l) => (
                        <p key={l.id} className={`${gaya.meta} ${gaya.revision}`}>Direvisi admin dari {LABEL_STATUS[l.statusLama]}: {l.alasan}</p>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        {tabEfektif === "hifzh" && (
          <>
            <section className={gaya.card} aria-busy={memuatSetoran}>
              <div className={gaya.cardHead}>
                <h2>Riwayat setoran</h2>
                {!memuatSetoran && !galatSetoran && <span className={gaya.meta}>{setoran.length} dimuat</span>}
              </div>
              {memuatSetoran && <RangkaDaftar jumlah={2} />}
              {galatSetoran && <div className={gaya.empty} role="alert">
                <p className={gaya.meta}>{galatSetoran}</p>
                <button type="button" className={gaya.secondary} onClick={() => void muatSetoran(batasSetoran)}>Coba lagi</button>
              </div>}
              {!memuatSetoran && !galatSetoran && (
                setoran.length === 0 ? <p className={gaya.meta}>Belum ada setoran tercatat untuk santri ini.</p> : (
                  <ul className={gaya.records}>
                    {setoran.map((s) => (
                      <li key={s.id} className={gaya.record}>
                        <div className={gaya.recordHead}>
                          <div className={gaya.recordInfo}>
                            <span className={gaya.rowTitle}>{s.surat} · ayat {s.ayatDari}–{s.ayatSampai}</span>
                            <span className={gaya.meta}>{JENIS_RINGKAS[s.jenis]}</span>
                          </div>
                          <LencanaNilai nilai={s.nilaiHuruf} />
                        </div>
                        <time className={gaya.meta} dateTime={s.tanggalMasehi}>{formatTanggal(s.tanggalMasehi)} · {s.tanggalHijriah}</time>
                        <span className={gaya.meta}>Hal. {s.halaman} · RG {s.rg} · KK {s.kk} · KB {s.kb}</span>
                        {s.catatanRincian && <p className={gaya.note}>Rincian kesalahan: {s.catatanRincian}</p>}
                        <span className={gaya.meta}>Penyimak: {s.penyimakNama}</span>
                        {s.tugasBerikutnya && <p className={gaya.note}>Tugas berikutnya: {s.tugasBerikutnya}</p>}
                      </li>
                    ))}
                  </ul>
                )
              )}
              {!memuatSetoran && !galatSetoran && setoran.length >= batasSetoran && batasSetoran < 200 && (
                <button type="button" className={gaya.secondary} onClick={() => setBatasSetoran((b) => b < 100 ? 100 : 200)}>Muat lebih banyak ({batasSetoran} terakhir)</button>
              )}
              <Bantuan judul="Cara penilaian setoran">
                <p>Nilai L (Lancar) / U (Ulang) dihitung otomatis dari kesalahan RG/KK/KB mengikuti aturan Buku Hafalan. Grafik mingguan dan bulanan tersedia di modul Rekap.</p>
                {Object.values(LABEL_JENIS_SETORAN).map((label) => <p key={label}>{label}</p>)}
              </Bantuan>
            </section>
            <section className={gaya.card}>
              <div className={gaya.cardHead}><h2>Tes semester hifzh</h2><span className={gaya.meta}>{ujian.length} hasil</span></div>
              {ujian.length === 0 ? <p className={gaya.meta}>Belum ada hasil tes semester untuk santri ini.</p> : (
                <ul className={gaya.records}>
                  {ujian.map((u) => (
                    <li key={u.id} className={gaya.record}>
                      <div className={gaya.recordHead}>
                        <div className={gaya.recordInfo}><span className={gaya.rowTitle}>Juz {u.juz}</span>
                          <span className={gaya.meta}>Hal. {u.halaman} · RG {u.rg} · KK {u.kk} · KB {u.kb}</span>
                        </div>
                        <LencanaHasil hasil={u.hasil} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <Bantuan judul="Cara penilaian tes">
                <p>Hasil per juz (M/BS/B/C/K/G) dihitung dari KB hasil konversi bertahap: 3 RG = 1 KK, 3 KK = 1 KB. Sekali majelis tes adalah 2 lembar.</p>
              </Bantuan>
            </section>
            {sumberHifzhContoh && <p className={gaya.meta}>Riwayat dan hasil tes Hifzh menggunakan data contoh fiksi.</p>}
          </>
        )}

        {tabEfektif === "diniyyah" && (
          <>
            <section className={gaya.card}>
              <div className={gaya.cardHead}><h2>Nilai per mata pelajaran</h2><span className={gaya.meta}>{ringkasanDiniyyah.length} mapel</span></div>
              <p className={gaya.meta}>Rata-rata gabungan menggunakan rumus sementara.</p>
              <div className={gaya.subjects}>
                {ringkasanDiniyyah.map((r) => (
                  <article key={r.mapel} className={gaya.subject}>
                    <div className={gaya.subjectHead}>
                      <h3>{r.mapel}</h3>
                      <div className={gaya.subjectAverage}>
                        <span className={gaya.meta}>Gabungan</span><strong>{formatNilai(r.rataGabungan)}</strong>
                      </div>
                    </div>
                    <dl className={gaya.subjectScores}>
                      <div><dt>Harian</dt><dd>{formatNilai(r.rataHarian)}</dd>{r.jumlahNilaiHarian > 0 && <span className={gaya.meta}>{r.jumlahNilaiHarian} nilai</span>}</div>
                      <div><dt>Ujian gasal</dt><dd>{formatNilai(r.ujianGasal)}</dd></div>
                      <div><dt>Ujian genap</dt><dd>{formatNilai(r.ujianGenap)}</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
              <Bantuan judul="Rumus dan daftar mata pelajaran">
                <p>{CATATAN_RUMUS_SEMENTARA}</p>
                <p>Mata pelajaran ({(namaMapel.length > 0 ? namaMapel : MAPEL_DINIYYAH_CONTOH).join(", ")}) dikelola dari modul Diniyyah oleh admin dan pengajar diniyyah.</p>
              </Bantuan>
            </section>
            <section className={gaya.card}>
              <div className={gaya.cardHead}><h2>Nilai harian terakhir</h2><span className={gaya.meta}>{Math.min(10, harianDiniyyah.length)} dari {harianDiniyyah.length}</span></div>
              {harianDiniyyah.length === 0 ? <p className={gaya.meta}>Belum ada nilai harian untuk santri ini.</p> : (
                <ul className={gaya.records}>
                  {harianDiniyyah.slice(0, 10).map((n) => (
                    <li key={n.id} className={gaya.record}>
                      <div className={gaya.recordHead}>
                        <div className={gaya.recordInfo}><span className={gaya.rowTitle}>{n.mapel}</span><time className={gaya.meta} dateTime={n.tanggal}>{formatTanggal(n.tanggal)}</time></div>
                        <strong className={gaya.rowTitle}>{formatNilai(n.nilai)}</strong>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className={gaya.card}>
              <h2>Jadwal diniyyah</h2>
              {jadwalDiniyyah.length === 0 ? <p className={gaya.meta}>Slot jadwal belum tersedia.</p> : (
                <ul className={gaya.records}>
                  {jadwalDiniyyah.map((j) => (
                    <li key={j.id} className={gaya.record}><div className={gaya.scheduleRow}><span className={gaya.rowTitle}>{j.jamLabel}</span><span className={gaya.meta}>{j.mapel ?? "Belum ditetapkan"}</span></div></li>
                  ))}
                </ul>
              )}
              {jadwalDiniyyah.some((j) => !j.mapel) && <p className={gaya.meta}>Mapel yang belum ditetapkan menunggu jadwal resmi pondok.</p>}
            </section>
          </>
        )}

        {tabEfektif === "catatan" && (
          <section className={gaya.card}>
            <div className={gaya.cardHead}><h2>Catatan keseharian</h2><span className={gaya.meta}>{catatan.length} catatan</span></div>
            {catatan.length === 0 ? <p className={gaya.meta}>Belum ada catatan untuk santri ini.</p> : (
              <ul className={gaya.records}>
                {catatan.map((c) => {
                  const ikonKat = IKON_KATEGORI_CATATAN[c.kategori];
                  return (
                    <li key={c.id} className={gaya.record}>
                      <div className={gaya.noteRow}>
                        <LingkaranIkon nama={ikonKat.ikon} warna={ikonKat.warna} />
                        <div className={gaya.noteContent}>
                          <span className={gaya.rowTitle}>{LABEL_KATEGORI_CATATAN[c.kategori]}</span>
                          <time className={gaya.meta} dateTime={c.tanggal}>{formatTanggal(c.tanggal)}</time>
                          <p className={gaya.note}>{c.isi}</p>
                          <p className={gaya.meta}>Pelapor: {c.pelaporNama}</p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
