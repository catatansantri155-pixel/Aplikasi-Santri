"use client";
import TombolLaporan from "@/components/TombolLaporan";
import PilihCari from "@/components/PilihCari";
import { kehadiranLaporan } from "@/lib/laporan-bagian";

import styles from "../akademik-ui.module.css";
import { Ikon } from "@/components/Ikon";
import { Putaran, RangkaKartu } from "@/components/Muat";

/**
 * Halaman Kehadiran — Jalur C, Tahap 2.
 * 1) Formulir cepat: pilih tanggal + sesi (hifzh/diniyyah/
 *    ekstrakurikuler + slot jadwal),
 *    lalu beri status H/S/I/A/T untuk satu kelas dan simpan sekaligus.
 * 2) Revisi status: HANYA tampil untuk peran admin. Perubahan status
 *    diajukan lewat lapisan data yang memanggil RPC revisi_kehadiran()
 *    (alasan wajib, selalu tercatat di log revisi) — tidak ada jalan
 *    mengubah status secara langsung dari halaman ini.
 * Selama env Supabase belum terisi, semua berjalan di atas DATA CONTOH
 * FIKSI (profil contoh adalah admin, agar bagian revisi bisa diuji) dan
 * halaman ini menandainya dengan jelas.
 *
 * Perbaikan audit Fase 1 (3 Nov 2026):
 * - "Tandai semua Hadir" diganti "Isi yang kosong sebagai Hadir"
 *   (tidak menimpa pilihan yang sudah dibuat); penimpaan total tetap
 *   ada sebagai tindakan sekunder berkonsfirmasi.
 * - Label Simpan menyebut cakupan (jumlah entri + kelas) dan sisa
 *   yang belum diisi.
 * - Ganti tanggal/sesi/jadwal saat ada perubahan belum tersimpan
 *   meminta konfirmasi buang perubahan.
 * - Baris yang statusnya SUDAH tersimpan tampil sebagai lencana
 *   baca-saja untuk non-admin (dan tidak ikut dikirim ulang saat
 *   menyimpan); perubahan status tersimpan hanya lewat revisi admin.
 *
 * Mode pantauan admin (keputusan user 4 Nov 2026): untuk ADMIN,
 * formulir isian massal disembunyikan (baris tampil baca-saja dan
 * tombol aksi massal hilang, catatan mode pantauan tampil) —
 * daftar/ringkasan sesi dan formulir REVISI tetap tampil, karena
 * memantau + mengoreksi memang tugas admin. Gerbangnya bolehInput
 * di src/lib/akses.ts; mode contoh tidak berubah.
 *
 * Gerbang jenis sesi (perintah user 21 Nov 2026): halaman ini dipakai
 * bersama admin + para pengajar, tetapi sebelumnya pengajar bisa
 * berpindah ke sesi milik peran lain dan membaca baris
 * tersimpannya — kebocoran tampilan lintas peran. Kini jenis sesi
 * yang tampil & termuat mengikuti daftarSesiUntukSemuaPeran di
 * src/lib/akses.ts: pengajar hifzh hanya sesi hifzh, pengajar
 * diniyyah hanya sesi diniyyah, pengajar ekstrakurikuler hanya sesi
 * ekstrakurikuler (tanpa pemindah sesi), pengajar rangkap melihat
 * gabungan sesi semua perannya, admin tetap semua sesi
 * dengan pemisah yang jelas. Data tidak dimuat sama sekali sebelum
 * profil diketahui, agar tidak ada kedipan data sesi peran lain.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PenandaTahap from "@/components/PenandaTahap";
import KartuGalat from "@/components/KartuGalat";
import PenjagaModul from "@/components/PenjagaModul";
import AvatarInisial from "@/components/AvatarInisial";
import {
  bolehInputSemuaPeran,
  bolehRevisiKehadiran,
  daftarSesiUntukSemuaPeran,
  pesanModePantauan,
  type JenisSesi,
} from "@/lib/akses";
import {
  hitungKosong,
  hitungTertimpa,
  isiKosongSebagaiHadir,
  timpaSemuaJadiHadir,
} from "@/lib/kehadiran-isi";
import { ambilDaftarMapel } from "@/lib/data/diniyyah";
import { ambilDaftarKegiatan } from "@/lib/data/ekstrakurikuler";
import {
  ambilDaftarSantri,
  saringanKelasModulSaya,
  type Santri,
} from "@/lib/data/santri";
import {
  ajukanRevisiKehadiran,
  ambilJadwalSesi,
  ambilKehadiran,
  ambilProfilSaya,
  LABEL_SESI,
  LABEL_STATUS,
  simpanKehadiranMassal,
  SINGKATAN_STATUS,
  STATUS_KEHADIRAN,
  type BarisKehadiran,
  type EntriKehadiranBaru,
  type JadwalSesi,
  type ProfilSaya,
  type SesiKehadiran,
  type StatusKehadiran,
} from "@/lib/data/kehadiran";

function tanggalHariIni(): string {
  const d = new Date();
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
}

/** Label ringkas tanggal untuk baris konteks filter di HP. */
function formatTanggalRingkas(tanggalIso: string): string {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggalIso);
  if (!cocok) return tanggalIso;
  const tanggal = new Date(
    Number(cocok[1]),
    Number(cocok[2]) - 1,
    Number(cocok[3]),
    12,
  );
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(tanggal);
  } catch {
    return tanggalIso;
  }
}

/**
 * Gerbang peran modul (src/lib/akses.ts): halaman Kehadiran hanya
 * dirender untuk admin & para pengajar; musyrif/wali menerima pesan
 * penolakan dari PenjagaModul dan form isian tidak dirender sama
 * sekali — termasuk revisi, yang di dalam halaman tetap khusus admin.
 */
export default function HalamanKehadiran() {
  return (
    <PenjagaModul modul="kehadiran">
      <IsiHalamanKehadiran />
    </PenjagaModul>
  );
}

function IsiHalamanKehadiran() {
  const [profil, setProfil] = useState<ProfilSaya | null>(null);
  /** Profil sudah selesai dicoba muat (berhasil atau gagal). Selama
      belum, TIDAK ada data sesi yang dimuat/dirender — gerbang sesi
      per peran tidak boleh berkedip menampilkan sesi peran lain. */
  const [profilDimuat, setProfilDimuat] = useState(false);
  const [semuaSantri, setSemuaSantri] = useState<Santri[]>([]);
  /** Kelas tautan saya per jenis sesi (penautan pengajar-kelas);
      null per sesi = tanpa saringan (admin/contoh/belum migrasi). */
  const [kelasTautanSesi, setKelasTautanSesi] = useState<
    Partial<Record<SesiKehadiran, Set<string> | null>>
  >({});
  const [sumberContoh, setSumberContoh] = useState(false);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);

  // Pilihan formulir
  const [tanggal, setTanggal] = useState<string>(() => tanggalHariIni());
  const [sesi, setSesi] = useState<SesiKehadiran>("hifzh");
  /** Filter tanggal/sesi terbuka di HP (audit visual 4 Nov 2026:
      konteks ringkas + tombol Ubah; di desktop selalu tampil). */
  const [daftarJadwal, setDaftarJadwal] = useState<JadwalSesi[]>([]);
  const [jadwalId, setJadwalId] = useState<string | null>(null);
  /** Pilihan mata pelajaran (diniyyah) / kegiatan (ekstrakurikuler)
      pertemuan ini; kosong untuk hifzh. Terisi otomatis dari mapel
      slot atau baris tersimpan, bisa diganti pengajar per pertemuan. */
  const [mapelPilihan, setMapelPilihan] = useState<string>("");
  const [daftarMapel, setDaftarMapel] = useState<string[]>([]);
  const [daftarKegiatan, setDaftarKegiatan] = useState<string[]>([]);
  const [tingkat, setTingkat] = useState<number>(1);

  // Isi formulir
  const [pilihan, setPilihan] = useState<Record<string, StatusKehadiran>>({});
  const [barisTersimpan, setBarisTersimpan] = useState<BarisKehadiran[]>([]);
  /** Ada perubahan pilihan yang belum tersimpan (penjaga konteks). */
  const [kotor, setKotor] = useState(false);
  const [pesanSimpan, setPesanSimpan] = useState<string | null>(null);
  const [sedangMenyimpan, setSedangMenyimpan] = useState(false);

  // Revisi (admin)
  const [revisiId, setRevisiId] = useState<string>("");
  const [revisiStatus, setRevisiStatus] = useState<StatusKehadiran>("hadir");
  const [revisiAlasan, setRevisiAlasan] = useState("");
  const [pesanRevisi, setPesanRevisi] = useState<string | null>(null);
  const [sedangRevisi, setSedangRevisi] = useState(false);

  /* Jenis sesi yang boleh tampil untuk peran yang masuk — satu-
     satunya sumber kebenaran gerbang sesi halaman ini. */
  const sesiBoleh: JenisSesi[] = useMemo(
    () =>
      daftarSesiUntukSemuaPeran(
        profil?.semuaPeran ?? (profil ? [profil.peran] : null),
      ),
    [profil],
  );
  /* Sesi yang benar-benar dipakai memuat & merender data: pilihan
     pengguna hanya berlaku bila termasuk hak perannya; bila tidak
     (mis. bawaan "hifzh" untuk pengajar diniyyah), pakai sesi
     pertama milik perannya. */
  const sesiEfektif: SesiKehadiran = sesiBoleh.includes(sesi)
    ? sesi
    : (sesiBoleh[0] ?? "hifzh");

  /* Muat profil + daftar santri sekali; juga target tombol coba lagi. */
  const muatAwal = useCallback(async () => {
    setGalatMuat(null);
    try {
      const [profilHasil, santriHasil, mapelHasil, kegiatanHasil] =
        await Promise.all([
          ambilProfilSaya(),
          ambilDaftarSantri(),
          ambilDaftarMapel().catch(() => null),
          ambilDaftarKegiatan().catch(() => null),
        ]);
      if (mapelHasil)
        setDaftarMapel(
          mapelHasil.data.filter((m) => m.aktif).map((m) => m.nama),
        );
      if (kegiatanHasil)
        setDaftarKegiatan(
          kegiatanHasil.data.filter((k) => k.aktif).map((k) => k.nama),
        );
      setProfil(profilHasil.data);
      setSemuaSantri(santriHasil.data);
      const [tautanHifzh, tautanDiniyyah, tautanEkstra] = await Promise.all([
        saringanKelasModulSaya("pengajar_hifzh"),
        saringanKelasModulSaya("pengajar_diniyyah"),
        saringanKelasModulSaya("pengajar_ekstrakurikuler"),
      ]);
      setKelasTautanSesi({
        hifzh: tautanHifzh,
        diniyyah: tautanDiniyyah,
        ekstrakurikuler: tautanEkstra,
      });
      setSumberContoh(profilHasil.sumberContoh || santriHasil.sumberContoh);
    } catch (e: unknown) {
      setGalatMuat(
        e instanceof Error ? e.message : "Gagal memuat data kehadiran.",
      );
    } finally {
      setProfilDimuat(true);
    }
  }, []);

  useEffect(() => {
    void muatAwal();
  }, [muatAwal]);

  /* Jadwal mengikuti jenis sesi EFEKTIF (sudah tersaring peran), dan
     hanya dimuat setelah profil diketahui. */
  useEffect(() => {
    if (!profilDimuat) return;
    let aktif = true;
    ambilJadwalSesi(sesiEfektif)
      .then((hasil) => {
        if (!aktif) return;
        setDaftarJadwal(hasil.data);
        setJadwalId(hasil.data[0]?.id ?? null);
      })
      .catch(() => {
        if (aktif) setDaftarJadwal([]);
      });
    return () => {
      aktif = false;
    };
  }, [sesiEfektif, profilDimuat]);

  /* Baris tersimpan untuk tanggal+sesi+slot terpilih → isi awal formulir
     sekaligus sumber daftar revisi. */
  const muatBarisTersimpan = useCallback(async () => {
    const hasil = await ambilKehadiran(
      tanggal,
      sesiEfektif,
      jadwalId ?? undefined,
    );
    setBarisTersimpan(hasil.data);
    // Mapel pertemuan mengikuti baris tersimpan bila sudah ada;
    // bila belum, efek di bawah mengisinya dari mapel slot.
    setMapelPilihan(hasil.data.find((b) => b.mapel)?.mapel ?? "");
    const awal: Record<string, StatusKehadiran> = {};
    for (const b of hasil.data) awal[b.santriId] = b.status;
    setPilihan(awal);
    // Isi awal dari basis data bukan perubahan pengguna.
    setKotor(false);
    setRevisiId(hasil.data[0]?.id ?? "");
  }, [tanggal, sesiEfektif, jadwalId]);

  useEffect(() => {
    if (!profilDimuat) return;
    muatBarisTersimpan().catch(() => setBarisTersimpan([]));
  }, [muatBarisTersimpan, profilDimuat]);

  const santriKelas = useMemo(() => {
    const kelasTautan = kelasTautanSesi[sesiEfektif];
    return semuaSantri.filter(
      (s) =>
        s.kelasTingkat === tingkat &&
        (!kelasTautan || kelasTautan.has(s.kelasId)),
    );
  }, [semuaSantri, tingkat, kelasTautanSesi, sesiEfektif]);

  /* Kelas awal mengikuti tautan pengajar (audit fungsional
     27 Des 2026): pengajar yang hanya tertaut Kelas 2/3 tidak lagi
     membuka halaman pada daftar Kelas 1 yang kosong. Hanya saat
     halaman pertama dimuat / sesi berganti — klik kelas manual
     sesudahnya tidak dilawan. Admin (tanpa saringan) tetap Kelas 1. */
  const sesiKelasOtomatis = useRef<SesiKehadiran | null>(null);
  useEffect(() => {
    if (!profilDimuat || sesiKelasOtomatis.current === sesiEfektif) return;
    const kelasTautan = kelasTautanSesi[sesiEfektif];
    if (kelasTautan === undefined) return; // tautan belum termuat
    sesiKelasOtomatis.current = sesiEfektif;
    if (!kelasTautan || kelasTautan.size === 0) return;
    const tingkatTautan = semuaSantri
      .filter((s) => kelasTautan.has(s.kelasId))
      .map((s) => s.kelasTingkat);
    if (tingkatTautan.length && !tingkatTautan.includes(tingkat)) {
      setTingkat(Math.min(...tingkatTautan));
    }
  }, [profilDimuat, sesiEfektif, kelasTautanSesi, semuaSantri, tingkat]);

  /** Slot yang tampil untuk kelas terpilih: slot kelas itu ditambah
      slot semua kelas (kelasId kosong, termasuk slot lama). Kelas
      dipilih dulu agar jam sama yang beda pelajaran antar kelas
      tidak membingungkan pengajar. */
  const jadwalKelas = useMemo(
    () =>
      daftarJadwal.filter(
        (j) => j.kelasTingkat === null || j.kelasTingkat === tingkat,
      ),
    [daftarJadwal, tingkat],
  );

  /* Ganti kelas/sesi: slot terpilih yang bukan milik kelas ini
     diganti slot pertama kelas ini agar mapelnya ikut benar. */
  useEffect(() => {
    if (jadwalId && !jadwalKelas.some((j) => j.id === jadwalId)) {
      setJadwalId(jadwalKelas[0]?.id ?? null);
      setMapelPilihan("");
    }
  }, [jadwalKelas, jadwalId]);

  /** Slot jadwal terpilih — untuk baris konteks kartu formulir. */
  const jadwalTerpilih = useMemo(
    () => daftarJadwal.find((j) => j.id === jadwalId) ?? null,
    [daftarJadwal, jadwalId],
  );

  /* Isi awal mapel dari mapel slot terpilih bila baris tersimpan
     belum punya mapel dan pengajar belum memilih sendiri. */
  useEffect(() => {
    if (sesiEfektif === "hifzh") return;
    const mapelTersimpan = barisTersimpan.find((b) => b.mapel)?.mapel;
    if (!mapelPilihan && !mapelTersimpan && jadwalTerpilih?.mapel) {
      setMapelPilihan(jadwalTerpilih.mapel);
    }
  }, [sesiEfektif, jadwalTerpilih, mapelPilihan, barisTersimpan]);

  /** Opsi kolom mapel sesuai sesi; nilai tersimpan/slot yang tidak
      ada di daftar aktif tetap ditampilkan agar tidak hilang. */
  const opsiMapel = useMemo(() => {
    const dasar =
      sesiEfektif === "diniyyah"
        ? daftarMapel
        : sesiEfektif === "ekstrakurikuler"
          ? daftarKegiatan
          : [];
    const semua = [...dasar];
    for (const nilai of [mapelPilihan, jadwalTerpilih?.mapel ?? ""]) {
      if (nilai && !semua.includes(nilai)) semua.push(nilai);
    }
    return semua;
  }, [sesiEfektif, daftarMapel, daftarKegiatan, mapelPilihan, jadwalTerpilih]);

  const namaSantri = useCallback(
    (id: string) => semuaSantri.find((s) => s.id === id)?.nama ?? id,
    [semuaSantri],
  );

  const jumlahTerisi = santriKelas.filter((s) => pilihan[s.id]).length;

  // Revisi tetap khusus admin — aturan terpusat di src/lib/akses.ts.
  const adalahAdmin = profil
    ? profil.semuaPeran.some((peran) => bolehRevisiKehadiran(peran))
    : false;

  /* Mode pantauan admin: admin tidak mengisi kehadiran dari nol
     (bolehInputSemuaPeran); formulir massal disembunyikan, daftar sesi dan
     revisi tetap tampil. Mode contoh (profil contoh admin) tidak
     diterapkan — sejalan doktrin peta akses di lib/akses.ts. */
  const pantauanAdmin =
    !sumberContoh &&
    profil !== null &&
    !bolehInputSemuaPeran(profil.semuaPeran, "kehadiran");

  /** Status yang sudah tersimpan di basis data, per santri. */
  const petaTersimpan = useMemo(
    () => new Map(barisTersimpan.map((b) => [b.santriId, b.status])),
    [barisTersimpan],
  );

  const idKelas = useMemo(() => santriKelas.map((s) => s.id), [santriKelas]);
  /** Id yang boleh diubah dari formulir ini: untuk non-admin, baris
      yang sudah tersimpan dikecualikan dari aksi massal juga. */
  const idBisaDiubah = useMemo(
    () =>
      santriKelas
        .filter((s) => adalahAdmin || !petaTersimpan.has(s.id))
        .map((s) => s.id),
    [santriKelas, adalahAdmin, petaTersimpan],
  );
  const jumlahBelumDiisi = hitungKosong(pilihan, idKelas);
  /** Entri yang benar-benar akan dikirim tombol Simpan: untuk
      non-admin, baris yang sudah tersimpan TIDAK dikirim ulang
      (status tersimpan hanya berubah lewat revisi admin). */
  const jumlahAkanDisimpan = santriKelas.filter(
    (s) => pilihan[s.id] && (adalahAdmin || !petaTersimpan.has(s.id)),
  ).length;

  /**
   * Penjaga konteks (audit Fase 1): mengganti tanggal/sesi/jadwal
   * memuat ulang isi formulir — bila masih ada perubahan belum
   * tersimpan, minta konfirmasi dulu; ditolak = konteks tidak berubah.
   */
  function mintaGantiKonteks(terapkan: () => void) {
    if (
      kotor &&
      !window.confirm(
        "Ada perubahan belum disimpan. Lanjutkan dan buang perubahan?",
      )
    ) {
      return;
    }
    terapkan();
  }

  async function tanganiSimpan() {
    setPesanSimpan(null);
    const entri: EntriKehadiranBaru[] = [];
    for (const s of santriKelas) {
      const status = pilihan[s.id];
      if (!status) continue;
      if (!adalahAdmin && petaTersimpan.has(s.id)) continue;
      entri.push({ santriId: s.id, status });
    }
    if (entri.length === 0) {
      setPesanSimpan(
        jumlahTerisi > 0 && !adalahAdmin
          ? "Semua status yang terisi pada sesi ini sudah tersimpan. Perubahan status tersimpan hanya lewat revisi admin."
          : "Belum ada santri yang diberi status. Ketuk H/S/I/A/T dulu.",
      );
      return;
    }
    setSedangMenyimpan(true);
    try {
      const hasil = await simpanKehadiranMassal({
        tanggal,
        sesiJenis: sesiEfektif,
        jadwalId,
        mapel: sesiEfektif === "hifzh" ? null : mapelPilihan || null,
        entri,
      });
      setPesanSimpan(
        `Tersimpan: ${hasil.data.tersimpan} santri untuk sesi ${LABEL_SESI[sesiEfektif]}${sesiEfektif !== "hifzh" && mapelPilihan ? ` mata pelajaran ${mapelPilihan}` : ""} tanggal ${tanggal}.` +
          (hasil.data.dilewatiAnakSendiri > 0
            ? " Kehadiran anak Anda sendiri dilewati — perlu diisi pengajar lain."
            : "") +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara, hilang saat halaman dimuat ulang penuh.)"
            : ""),
      );
      await muatBarisTersimpan();
    } catch (e: unknown) {
      setPesanSimpan(
        e instanceof Error ? e.message : "Gagal menyimpan kehadiran.",
      );
    } finally {
      setSedangMenyimpan(false);
    }
  }

  async function tanganiRevisi() {
    setPesanRevisi(null);
    if (!revisiId) {
      setPesanRevisi("Pilih dulu baris kehadiran yang akan direvisi.");
      return;
    }
    if (!revisiAlasan.trim()) {
      setPesanRevisi("Alasan revisi wajib diisi.");
      return;
    }
    setSedangRevisi(true);
    try {
      const hasil = await ajukanRevisiKehadiran({
        kehadiranId: revisiId,
        statusBaru: revisiStatus,
        alasan: revisiAlasan,
      });
      setPesanRevisi(
        `Revisi tercatat: ${namaSantri(barisTersimpan.find((b) => b.id === revisiId)?.santriId ?? "")} dari ${LABEL_STATUS[hasil.data.statusLama]} menjadi ${LABEL_STATUS[hasil.data.statusBaru]}. Alasan tersimpan di log revisi.`,
      );
      setRevisiAlasan("");
      await muatBarisTersimpan();
    } catch (e: unknown) {
      setPesanRevisi(
        e instanceof Error ? e.message : "Revisi kehadiran gagal diajukan.",
      );
    } finally {
      setSedangRevisi(false);
    }
  }

  return (
    <div className={styles.root}>
      {sumberContoh && (
        <PenandaTahap teks="DATA CONTOH · FIKSI" />
      )}
      <header className="master-modul-hero"><div><h1 className="judul-halaman">Kehadiran</h1>
      <p className="subjudul">
        {pantauanAdmin
          ? "Pantau kehadiran santri dan ajukan revisi status."
          : `Catat kehadiran santri untuk sesi ${LABEL_SESI[sesiEfektif].toLowerCase()}.`}
      </p></div></header>

      {galatMuat && (
        <KartuGalat pesan={galatMuat} onCobaLagi={() => void muatAwal()} />
      )}

      {!profilDimuat && !galatMuat && <RangkaKartu />}

      {profilDimuat && (
        <>
      {/* ------------ Pilihan tanggal & sesi ------------ */}
      {/* Baris saringan prototipe: selalu terlihat, tanpa kartu dan
          tanpa label tampak (aria-label menjaga aksesibilitas).
          Pemindah jenis sesi HANYA dirender bila peran memang berhak
          atas lebih dari satu sesi (admin); pengajar melihat lencana
          sesi miliknya — tidak ada jalan berpindah ke sesi peran
          lain. Tanggal tampil juga dalam bentuk terbaca di samping
          pemilih tanggal agar konteks cepat terbaca. */}
      <section className={styles.card} aria-label="Filter kehadiran">
        <div className={styles.filterHead}><Ikon nama="kalender" ukuran={18} /><h2>Jadwal kehadiran</h2></div>
        <div className={styles.attendanceFilters}>
        <label className={styles.field}>Tanggal
        <input
          type="date"
          className="masukan"
          aria-label="Tanggal"
          value={tanggal}
          onChange={(e) => {
            const nilai = e.target.value;
            mintaGantiKonteks(() => setTanggal(nilai));
          }}
        />
        </label>
        <div className={styles.field}><span>Sesi</span>
        {sesiBoleh.length > 1 ? (
          <div className={`${styles.choiceGrid} ${styles.sessionChoices}`} role="group" aria-label="Jenis sesi">
            {sesiBoleh.map((jenis) => (
              <button
                key={jenis}
                type="button"
                aria-pressed={sesiEfektif === jenis}
                onClick={() => mintaGantiKonteks(() => setSesi(jenis))}
              >
                {LABEL_SESI[jenis]}
              </button>
            ))}
          </div>
        ) : (
          <div className={styles.sessionReadOnly}><Ikon nama="jam" ukuran={18} />{LABEL_SESI[sesiEfektif]}</div>
        )}
        </div>
        <div className={styles.field}><span>Kelas</span>
        <div className={styles.choiceGrid} role="group" aria-label="Kelas">
          {[1, 2, 3].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tingkat === t}
              onClick={() => setTingkat(t)}
            >
              Kelas {t}
            </button>
          ))}
        </div>
        </div>
        <label className={styles.field}>Slot jadwal
        <PilihCari ariaLabel="Slot jadwal" nilai={jadwalId??""} onUbah={(v)=>{const nilai=v||null;mintaGantiKonteks(()=>{setJadwalId(nilai);setMapelPilihan("");});}} placeholder={jadwalKelas.length===0?"Belum ada jadwal tersedia":"Ketik jam atau mapel…"} opsi={jadwalKelas.map(j=>({nilai:j.id,label:j.jamLabel+(j.mapel?` · ${j.mapel}`:"")+` · ${j.kelasNama ?? "Semua kelas"}`}))} />
        </label>
        {sesiEfektif !== "hifzh" && (
        <label className={styles.field}>{sesiEfektif === "diniyyah" ? "Mata pelajaran" : "Mata pelajaran / kegiatan"}
        <PilihCari ariaLabel={sesiEfektif === "diniyyah" ? "Mata pelajaran" : "Mata pelajaran / kegiatan"} nilai={mapelPilihan} onUbah={(v)=>{setMapelPilihan(v);setKotor(true);}} placeholder={opsiMapel.length===0?"Belum ada daftar tersedia":"Ketik nama pelajaran…"} opsi={[{nilai:"",label:"Belum dipilih"},...opsiMapel.map(nama=>({nilai:nama,label:nama}))]} />
        </label>
        )}
        </div>
      {jadwalKelas.length === 0 && (
        <p className="catatan-kaki" style={{ marginTop: -6 }}>
          Belum ada jadwal tersedia untuk sesi dan kelas ini — pencatatan tetap dapat
          dilanjutkan.
        </p>
      )}
      </section>

      {/* Baris ringkasan prototipe: hitungan per status + tindakan
          massal sebagai tombol hantu. "Timpa semua jadi Hadir"
          TETAP terlihat dengan konfirmasi yang menyebut jumlah
          tertimpa (pengecualian user). */}
      <section className={styles.card} aria-label="Ringkasan status">
        <div className={styles.gradeSectionHead}><h2>Ringkasan kelas {tingkat}</h2><span>{santriKelas.length} santri</span></div>
        <div className={styles.statusGrid}>
          {STATUS_KEHADIRAN.map((st) => (
            <div key={st} className={`${styles.statusTile} lencana--${st}`}>
              <strong>{santriKelas.filter((s) => pilihan[s.id] === st).length}</strong>
              <span>{LABEL_STATUS[st]}</span>
            </div>
          ))}
        </div>
        {!pantauanAdmin && <div className={styles.attendanceBulk}>
          <button
            type="button"
            className="tombol tombol-sekunder"
            disabled={sedangMenyimpan || !idBisaDiubah.some((id) => !pilihan[id])}
            onClick={() => {
              setPilihan((lama) => isiKosongSebagaiHadir(lama, idBisaDiubah));
              setKotor(true);
            }}
          >
            Isi yang kosong sebagai Hadir
          </button>
          <button
            type="button"
            className={`tombol tombol-sekunder ${styles.danger}`}
            disabled={sedangMenyimpan || idBisaDiubah.length === 0}
            onClick={() => {
              const tertimpa = hitungTertimpa(pilihan, idBisaDiubah);
              if (
                tertimpa > 0 &&
                !window.confirm(
                  `${tertimpa} status yang sudah dipilih akan tertimpa menjadi Hadir. Lanjutkan?`,
                )
              ) {
                return;
              }
              setPilihan((lama) => timpaSemuaJadiHadir(lama, idBisaDiubah));
              setKotor(true);
            }}
          >
            Timpa semua jadi Hadir
          </button>
        </div>}
      </section>

      {/* ------------ Formulir cepat satu kelas ------------ */}
      <section className={`kartu hadir-daftar ${styles.card}`}>
        <h2>
          Kelas {tingkat} — Sesi {LABEL_SESI[sesiEfektif]}
        </h2>
        <p>
          {formatTanggalRingkas(tanggal)}
          {jadwalTerpilih ? ` · Slot ${jadwalTerpilih.jamLabel}` : ""}
          {sesiEfektif !== "hifzh" && mapelPilihan
            ? ` · Mata pelajaran ${mapelPilihan}`
            : jadwalTerpilih?.mapel
              ? ` · ${jadwalTerpilih.mapel}`
              : ""}{" "}

        </p>
        <div className={styles.progressHead}><strong>{jumlahTerisi} dari {santriKelas.length} santri terisi</strong><span>{jumlahBelumDiisi} belum diisi</span></div>
        <progress className={styles.progress} aria-label="Progres pencatatan kelas" value={jumlahTerisi} max={santriKelas.length || 1} />
        {pantauanAdmin && (
          <p className="catatan-pantauan" role="note">
            {pesanModePantauan("pengajar hifzh dan pengajar diniyyah")}
          </p>
        )}
        {!adalahAdmin && barisTersimpan.length > 0 && (
          <p className="catatan-kaki" style={{ marginTop: -6 }}>
            Baris bertanda &ldquo;Tersimpan&rdquo; hanya tampil sebagai lencana.
            Perubahan status tersimpan hanya lewat revisi admin.
          </p>
        )}
        <div className="hadir-baris-list">
          {santriKelas.map((s) => {
            // Non-admin: status yang sudah tersimpan di basis data
            // tampil baca-saja (bukan tombol aktif) — audit Fase 1.
            // Admin (mode pantauan): SEMUA baris baca-saja — yang
            // belum terisi pun tidak bisa diisi dari sini.
            const statusTersimpan = petaTersimpan.get(s.id);
            const bacaSaja =
              pantauanAdmin || (!adalahAdmin && statusTersimpan !== undefined);
            return (
              <div key={s.id} className="baris-kehadiran">
                <div className="hadir-identitas">
                  <AvatarInisial nama={s.nama} ukuran="kecil" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className={styles.name}>
                      {s.nama}
                    </div>
                    <div className={styles.meta}>
                      {s.nis ? `NIS ${s.nis} · ` : ""}Ayah/Wali: {s.namaAyahWali}
                    </div>
                  </div>
                </div>
                {bacaSaja ? (
                  <div className={styles.attendanceReadOnly}>
                    {statusTersimpan !== undefined ? (
                      <>
                        <span
                          className={`lencana lencana--besar lencana--${statusTersimpan}`}
                        >
                          {LABEL_STATUS[statusTersimpan as StatusKehadiran]}
                        </span>
                        <span
                          className={styles.meta}
                        >
                          Tersimpan
                        </span>
                      </>
                    ) : (
                      <span
                        className={styles.meta}
                      >
                        Belum diisi
                      </span>
                    )}
                  </div>
                ) : (
                  <div
                    className="pil-status-grup"
                    role="group"
                    aria-label={`Status kehadiran ${s.nama}`}
                  >
                    {STATUS_KEHADIRAN.map((st) => {
                      const terpilih = pilihan[s.id] === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          className={`pil-status pil-status--${st}`}
                          aria-pressed={terpilih}
                          aria-label={LABEL_STATUS[st]}
                          title={LABEL_STATUS[st]}
                          disabled={sedangMenyimpan}
                          onClick={() => {
                            setPilihan((lama) => ({ ...lama, [s.id]: st }));
                            setKotor(true);
                          }}
                        >
                          {SINGKATAN_STATUS[st]}
                          <span className="pil-status-label">
                            {LABEL_STATUS[st]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {santriKelas.length === 0 && <div className={styles.empty}><Ikon nama="santri" ukuran={26} /><strong>Belum ada santri</strong><p>Pilih kelas lain yang tersedia.</p></div>}
        </div>

        {!pantauanAdmin && (
          <div className="bilah-aksi hadir-simpan">
            {/* Bilah simpan tetap prototipe: status isian di kiri,
              tombol simpan di kanan. Tindakan massal pindah ke
              baris ringkasan di atas daftar. */}
            <span className="teks-bilah" role="status">
              {jumlahBelumDiisi > 0
                ? `${jumlahBelumDiisi} belum diisi`
                : "Semua santri kelas ini sudah terisi"}
            </span>
            <button
              type="button"
              className="tombol"
              onClick={tanganiSimpan}
              disabled={sedangMenyimpan || jumlahAkanDisimpan === 0}
            >
              {sedangMenyimpan && <Putaran />}{" "}
              {sedangMenyimpan
                ? "Menyimpan…"
                : `Simpan ${jumlahAkanDisimpan} kehadiran · Kelas ${tingkat}`}
            </button>
          </div>
        )}
        {pesanSimpan && (
          <p className="catatan-kaki" role="status" style={{ marginTop: 10 }}>
            {pesanSimpan}
          </p>
        )}
      </section>

        <TombolLaporan saring laporan={{judul:"Kehadiran kelas "+tingkat,cakupan:tanggal+" · "+LABEL_SESI[sesiEfektif]+(jadwalTerpilih?" · "+jadwalTerpilih.jamLabel:"")+(sesiEfektif!=="hifzh"&&mapelPilihan?" · Mata pelajaran "+mapelPilihan:""),contoh:sumberContoh,catatan:"Hanya status yang tersimpan di database; perubahan formulir belum disimpan tidak ikut.",bagian:[kehadiranLaporan(barisTersimpan.filter(b=>santriKelas.some(s=>s.id===b.santriId)&&b.tanggal===tanggal&&b.sesiJenis===sesiEfektif&&(!jadwalId||b.jadwalId===jadwalId)),santriKelas)]}} muat={async()=>{const hasil=await ambilKehadiran(tanggal,sesiEfektif,jadwalId??undefined);return {judul:"Kehadiran kelas "+tingkat,cakupan:tanggal+" · "+LABEL_SESI[sesiEfektif]+(jadwalTerpilih?" · "+jadwalTerpilih.jamLabel:"")+(sesiEfektif!=="hifzh"&&mapelPilihan?" · Mata pelajaran "+mapelPilihan:""),contoh:hasil.sumberContoh,catatan:"Hanya status tersimpan.",bagian:[kehadiranLaporan(hasil.data.filter(b=>santriKelas.some(s=>s.id===b.santriId)),santriKelas)]}}} nonaktif={!profilDimuat||!!galatMuat||!santriKelas.length}/>

      {/* ------------ Revisi — KHUSUS ADMIN ------------ */}
      {adalahAdmin ? (
        <section className={`kartu hadir-revisi ${styles.card}`}>
          <h2>Revisi kehadiran</h2>
          <span className={styles.revisionBadge}><Ikon nama="perisai" ukuran={15} /> Khusus Admin Utama</span>
          <p>
            Status yang sudah tersimpan hanya bisa diubah lewat revisi ini.
            Setiap revisi wajib beralasan dan tercatat di log revisi.
          </p>
          <div className="formulir" style={{ maxWidth: "100%" }}>
            <label>
              Kehadiran tersimpan
              <PilihCari ariaLabel="Kehadiran tersimpan" nilai={revisiId} onUbah={setRevisiId} placeholder={barisTersimpan.length===0?"Belum ada data tersimpan":"Ketik nama santri…"} opsi={barisTersimpan.map(b=>({nilai:b.id,label:`${namaSantri(b.santriId)} — ${LABEL_STATUS[b.status]}`}))} />
            </label>
            <label>
              Status baru
              <select
                className="masukan"
                value={revisiStatus}
                onChange={(e) =>
                  setRevisiStatus(e.target.value as StatusKehadiran)
                }
              >
                {STATUS_KEHADIRAN.map((st) => (
                  <option key={st} value={st}>
                    {LABEL_STATUS[st]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Alasan revisi (wajib)
              <textarea
                className="masukan"
                value={revisiAlasan}
                onChange={(e) => setRevisiAlasan(e.target.value)}
                required
                rows={3}
                placeholder="Tuliskan alasan perubahan status…"
              />
            </label>
            {barisTersimpan.length === 0 && <p className={styles.meta}>Simpan kehadiran terlebih dahulu untuk mengajukan revisi.</p>}
            <button
              type="button"
              className="tombol"
              onClick={tanganiRevisi}
              disabled={sedangRevisi || !revisiId || !revisiAlasan.trim()}
            >
              {sedangRevisi && <Putaran />}{" "}
              {sedangRevisi ? "Mengajukan…" : "Ajukan revisi"}
            </button>
          </div>
          {pesanRevisi && (
            <p className="catatan-kaki" role="status" style={{ marginTop: 10 }}>
              {pesanRevisi}
            </p>
          )}
        </section>
      ) : null}
        </>
      )}
    </div>
  );
}
