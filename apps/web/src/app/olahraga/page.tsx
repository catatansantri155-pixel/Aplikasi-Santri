"use client";
import { baca, hapus, perubahan, pulihkan } from "@/lib/draf-absensi";
import { useDrafAbsensi } from "@/lib/use-draf-absensi";
import TombolLaporan from "@/components/TombolLaporan";
import { sesiOlahragaLaporan, hadirOlahragaLaporan } from "@/lib/laporan-bagian";
import { labelPeriodeLaporan } from "@/lib/laporan-unduh";
import ui from "../kesantrian-ui.module.css";
import { Putaran } from "@/components/Muat";

/**
 * Halaman Olahraga.
 * 1) Buat sesi baru di kepala halaman (audit Fase 3): pilih tanggal
 *    (hari diturunkan otomatis) + isi kegiatan. Jadwal rutin pondok:
 *    AHAD PAGI & KAMIS PAGI — tanggal lain tetap boleh dipilih.
 * 2) Daftar sesi olahraga (satu sesi per tanggal) berkartu: tanggal &
 *    hari, kegiatan, dan ringkasan jumlah Hadir; urut terbaru dulu,
 *    tampil 10 pertama dengan tombol "Muat lebih banyak".
 * 3) Kehadiran per sesi: beri status H/S/I/A/T per santri dan simpan
 *    sekaligus, meniru pola halaman Kehadiran.
 * Selama env Supabase belum terisi, semua berjalan di atas DATA CONTOH
 * FIKSI dan halaman ini menandainya dengan jelas.
 *
 * Halaman ini hanya mengelola sesi & kehadiran. Belum ada keputusan
 * user apakah olahraga juga dinilai — tidak ada isian nilai di sini.
 *
 * Perbaikan audit Fase 1 (3 Nov 2026): aksi massal diganti "Isi yang
 * kosong sebagai Hadir" (tidak menimpa pilihan yang sudah dibuat;
 * penimpaan total menjadi tindakan sekunder berkonsfirmasi), dan
 * tombol Simpan menyebut cakupan yang benar-benar dikirim — semua
 * status terisi pada sesi ini, termasuk santri yang sedang
 * tersembunyi oleh filter kelas (dijelaskan di keterangan tombol).
 *
 * Mode pantauan admin (keputusan user 4 Nov 2026): untuk ADMIN,
 * formulir "Buat sesi" disembunyikan dan penandaan kehadiran menjadi
 * baca-saja — daftar sesi tetap tampil; membuat sesi & mengisi
 * kehadiran adalah tugas pengajar & musyrif (bolehInput di
 * src/lib/akses.ts).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FilterPeriode from "@/components/FilterPeriode";
import {
  cocokPeriode,
  SEMUA_PERIODE,
  type FilterPeriode as NilaiFilter,
} from "@/lib/filter-periode";
import PenandaTahap from "@/components/PenandaTahap";
import KartuGalat from "@/components/KartuGalat";
import PenjagaModul from "@/components/PenjagaModul";
import AvatarInisial from "@/components/AvatarInisial";
import PilihStatusRingkas from "@/components/PilihStatusRingkas";
import {
  hitungTertimpa,
  isiKosongSebagaiHadir,
  timpaSemuaJadiHadir,
} from "@/lib/kehadiran-isi";
import { ambilDaftarSantri, type Santri } from "@/lib/data/santri";
import { bolehInputSemuaPeran, pesanModePantauan } from "@/lib/akses";
import {
  ambilProfilSaya,
  LABEL_STATUS,
  SINGKATAN_STATUS,
  STATUS_KEHADIRAN,
  type ProfilSaya,
  type StatusKehadiran,
} from "@/lib/data/kehadiran";
import {
  ambilDaftarSesi,
  ambilKehadiranSesi,
  apakahHariOlahragaRutin,
  buatSesiBaru,
  formatTanggalPanjang,
  hapusSesiOlahraga,
  hariDariTanggal,
  simpanKehadiranSesi,
  ubahSesiOlahraga,
  type SesiOlahraga,
} from "@/lib/data/olahraga";

function tanggalHariIni(): string {
  const d = new Date();
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
}

/**
 * Gerbang peran modul (src/lib/akses.ts): halaman Olahraga hanya
 * dirender untuk staf (admin, kedua pengajar, musyrif); wali menerima
 * pesan penolakan dari PenjagaModul dan isi modul tidak dirender.
 */
export default function HalamanOlahraga() {
  return (
    <PenjagaModul modul="olahraga">
      <IsiHalamanOlahraga />
    </PenjagaModul>
  );
}

function IsiHalamanOlahraga() {
  const [profil, setProfil] = useState<ProfilSaya | null>(null);
  const [semuaSantri, setSemuaSantri] = useState<Santri[]>([]);
  const [daftarSesi, setDaftarSesi] = useState<SesiOlahraga[]>([]);
  const [sumberContoh, setSumberContoh] = useState(false);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);

  // Sesi terpilih & isi kehadirannya
  const [sesiId, setSesiId] = useState<string | null>(null);
  const [pilihan, setPilihan] = useState<Record<string, StatusKehadiran>>({});
  const [memuatKehadiran, setMemuatKehadiran] = useState(false);
  const [galatKehadiran, setGalatKehadiran] = useState("");
  const generasiKehadiran = useRef(0);
  const [filterKelas, setFilterKelas] = useState<string>("semua");
  // Daftar sesi tampil bertahap: 10 pertama, +10 per ketuk (audit Fase 3).
  const [batasSesi, setBatasSesi] = useState(10);
  const [pesanSimpan, setPesanSimpan] = useState<string | null>(null);
  const [sedangMenyimpan, setSedangMenyimpan] = useState(false);

  // Formulir sesi baru
  const [tanggalBaru, setTanggalBaru] = useState<string>(() =>
    tanggalHariIni(),
  );
  const [kegiatanBaru, setKegiatanBaru] = useState("");
  const [catatanBaru, setCatatanBaru] = useState("");
  const [pesanBuat, setPesanBuat] = useState<string | null>(null);
  const [sedangMembuat, setSedangMembuat] = useState(false);

  // Kelola sesi terpilih (ubah & hapus sesi)
  const [editSesiTerbuka, setEditSesiTerbuka] = useState(false);
  const [eTanggal, setETanggal] = useState("");
  const [eKegiatan, setEKegiatan] = useState("");
  const [eCatatan, setECatatan] = useState("");
  const [pesanSesi, setPesanSesi] = useState<string | null>(null);
  const [sibukSesi, setSibukSesi] = useState(false);

  const muatDaftarSesi = useCallback(async (pilihId?: string | null) => {
    const hasil = await ambilDaftarSesi();
    setDaftarSesi(hasil.data);
    setSumberContoh((lama) => lama || hasil.sumberContoh);
    setSesiId((lama) => {
      const target = pilihId !== undefined ? pilihId : lama;
      if (target && hasil.data.some((s) => s.id === target)) return target;
      return hasil.data[0]?.id ?? null;
    });
    return hasil.data;
  }, []);

  /* Muat profil + daftar santri + daftar sesi sekali; juga target
     tombol coba lagi. */
  const muatAwal = useCallback(async () => {
    setGalatMuat(null);
    try {
      const [profilHasil, santriHasil, sesiHasil] = await Promise.all([
        ambilProfilSaya(),
        ambilDaftarSantri(["pengajar_hifzh", "pengajar_diniyyah", "musyrif"]),
        ambilDaftarSesi(),
      ]);
      setProfil(profilHasil.data);
      setSemuaSantri(santriHasil.data);
      setDaftarSesi(sesiHasil.data);
      const d = baca(profilHasil.data.id, "olahraga");
      if (d && sesiHasil.data.some(s => s.id === d.kunci)) {
        setSesiId(d.kunci);
      } else setSesiId(sesiHasil.data[0]?.id ?? null);
      setSumberContoh(
        profilHasil.sumberContoh ||
          santriHasil.sumberContoh ||
          sesiHasil.sumberContoh,
      );
    } catch (e: unknown) {
      setGalatMuat(
        e instanceof Error ? e.message : "Gagal memuat data olahraga.",
      );
    }
  }, []);

  useEffect(() => {
    void muatAwal();
  }, [muatAwal]);

  const [filterPeriode, setFilterPeriode] =
    useState<NilaiFilter>(SEMUA_PERIODE);
  const akun = profil?.id ?? "";
  const [asal, setAsal] = useState<Record<string, StatusKehadiran>>({});
  const [siap, setSiap] = useState<string | null>(null);
  const beda = perubahan(pilihan, asal);
  const jumlahBerubah = Object.keys(beda).length;
  useEffect(() => {
    if (sesiId && siap === sesiId && !jumlahBerubah && !memuatKehadiran) {
      hapus(akun, "olahraga", sesiId);
    }
  }, [akun, sesiId, siap, jumlahBerubah, memuatKehadiran]);
  const { posisi, pesan: pesanDraf } = useDrafAbsensi(akun,
    sesiId && siap === sesiId && jumlahBerubah ? {
      halaman: "olahraga", kunci: sesiId, pilihan: beda,
      asal: Object.fromEntries(Object.entries(asal).filter(([id]) => id in beda)),
      kelas: filterKelas, periode: filterPeriode, batas: batasSesi,
    } : null);

  /* Kehadiran tersimpan untuk sesi terpilih → isi awal formulir. */
  const muatKehadiran = useCallback(async (id: string) => {
    const generasi = ++generasiKehadiran.current;
    setSiap(null);
    setMemuatKehadiran(true);
    setGalatKehadiran("");
    try {
      const hasil = await ambilKehadiranSesi(id);
      if (generasi !== generasiKehadiran.current) return;
      const awal: Record<string, StatusKehadiran> = {};
      for (const b of hasil.data) awal[b.santriId] = b.status;
      setAsal(awal);
      const d = baca(akun, "olahraga", id);
      const lanjut = d && profil && (sumberContoh || bolehInputSemuaPeran(profil.semuaPeran, "olahraga"))
        ? pulihkan(d, awal, new Set(semuaSantri.map(s => s.id))) : {};
      if (d && Object.keys(lanjut).length) {
        setFilterKelas(d.kelas);
        setFilterPeriode(d.periode ?? SEMUA_PERIODE);
        setBatasSesi(d.batas ?? 10);
        posisi.current = d.y;
      } else if (d) hapus(akun, "olahraga", id);
      setPilihan({ ...awal, ...lanjut });
      setSiap(id);
    } catch (e) {
      if (generasi === generasiKehadiran.current) {
        setPilihan({});
        setGalatKehadiran(e instanceof Error ? e.message : "Kehadiran belum dapat dimuat.");
      }
    } finally {
      if (generasi === generasiKehadiran.current) setMemuatKehadiran(false);
    }
  }, [akun, posisi, profil, semuaSantri, sumberContoh]);

  useEffect(() => {
    setPilihan({});
    if (!sesiId) {
      setMemuatKehadiran(false);
      setGalatKehadiran("");
      return;
    }
    void muatKehadiran(sesiId);
    return () => { generasiKehadiran.current++; };
  }, [sesiId, muatKehadiran]);

  const sesiTerpilih = useMemo(
    () => daftarSesi.find((s) => s.id === sesiId) ?? null,
    [daftarSesi, sesiId],
  );

  /* Daftar sesi selalu urut tanggal terbaru dulu (audit Fase 3),
     apa pun urutan dari lapisan data; yang dirender dibatasi
     batasSesi dan diperluas lewat tombol "Muat lebih banyak". */
  const sesiTerurut = useMemo(
    () =>
      [...daftarSesi]
        .filter((s) => cocokPeriode(s.tanggal, filterPeriode))
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [daftarSesi, filterPeriode],
  );
  const sesiTampil = sesiTerurut.slice(0, batasSesi);

  const santriTampil = useMemo(
    () =>
      filterKelas === "semua"
        ? semuaSantri
        : semuaSantri.filter((s) => s.kelasTingkat === Number(filterKelas)),
    [semuaSantri, filterKelas],
  );

  const jumlahTerisi = Object.keys(pilihan).length;
  const hariBaru = tanggalBaru ? hariDariTanggal(tanggalBaru) : null;

  /* Mode pantauan admin: hanya mode Supabase dengan peran admin
     terkonfirmasi — buat sesi disembunyikan, kehadiran baca-saja.
     Mode contoh (profil contoh admin) tidak diterapkan. */
  const pantauanAdmin =
    !sumberContoh && profil !== null && !bolehInputSemuaPeran(profil.semuaPeran, "olahraga");

  async function tanganiBuatSesi() {
    setPesanBuat(null);
    if (!tanggalBaru) {
      setPesanBuat("Tanggal sesi wajib dipilih.");
      return;
    }
    if (!kegiatanBaru.trim()) {
      setPesanBuat("Kegiatan sesi wajib diisi.");
      return;
    }
    setSedangMembuat(true);
    try {
      const hasil = await buatSesiBaru({
        tanggal: tanggalBaru,
        kegiatan: kegiatanBaru,
        catatan: catatanBaru,
      });
      setPesanBuat(
        `Sesi tersimpan: ${hasil.data.kegiatan} — ${formatTanggalPanjang(hasil.data.tanggal)}.` +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara, hilang saat halaman dimuat ulang penuh.)"
            : ""),
      );
      setKegiatanBaru("");
      setCatatanBaru("");
      await muatDaftarSesi(hasil.data.id);
    } catch (e: unknown) {
      setPesanBuat(
        e instanceof Error ? e.message : "Gagal membuat sesi olahraga.",
      );
    } finally {
      setSedangMembuat(false);
    }
  }

  /* Aksi ubah/hapus sesi: tampil untuk Admin Utama dan staf pembuat
     sesi (policy olahraga_ubah; hapus oleh pemilik menunggu migrasi
     0007 — sebelum itu RLS hanya mengizinkan admin, dan lapisan data
     menyampaikan penolakannya sebagai pesan). Mode contoh: semua
     sesi boleh dikelola (data fiksi). Blok ini SENGAJA di luar mode
     pantauan admin: mengoreksi sesi memang tugas admin. */
  function bolehKelolaSesi(s: SesiOlahraga): boolean {
    if (sumberContoh) return true;
    if (!profil) return false;
    return profil.semuaPeran.includes("admin") || s.pengisiId === profil.id;
  }

  function mulaiUbahSesi() {
    if (!sesiTerpilih) return;
    setETanggal(sesiTerpilih.tanggal);
    setEKegiatan(sesiTerpilih.kegiatan);
    setECatatan(sesiTerpilih.catatan ?? "");
    setPesanSesi(null);
    setEditSesiTerbuka(true);
  }

  async function tanganiSimpanUbahSesi() {
    if (!sesiTerpilih) return;
    setSibukSesi(true);
    setPesanSesi(null);
    try {
      const hasil = await ubahSesiOlahraga(sesiTerpilih.id, {
        tanggal: eTanggal,
        kegiatan: eKegiatan,
        catatan: eCatatan,
      });
      setEditSesiTerbuka(false);
      setPesanSesi(
        `Sesi diperbarui: ${hasil.data.kegiatan} — ${formatTanggalPanjang(hasil.data.tanggal)}.`,
      );
      await muatDaftarSesi(sesiTerpilih.id);
    } catch (e: unknown) {
      setPesanSesi(
        e instanceof Error ? e.message : "Gagal mengubah sesi olahraga.",
      );
    } finally {
      setSibukSesi(false);
    }
  }

  async function tanganiHapusSesi() {
    if (!sesiTerpilih) return;
    if (
      !window.confirm(
        `Hapus sesi "${sesiTerpilih.kegiatan}" (${formatTanggalPanjang(sesiTerpilih.tanggal)})? Seluruh kehadiran pada sesi ini (${sesiTerpilih.jumlahTerisi} santri terisi) ikut terhapus. Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      return;
    }
    setSibukSesi(true);
    setPesanSesi(null);
    try {
      await hapusSesiOlahraga(sesiTerpilih.id);
      hapus(akun, "olahraga", sesiTerpilih.id);
      setSiap(null);
      setEditSesiTerbuka(false);
      setPesanSesi(
        `Sesi "${sesiTerpilih.kegiatan}" (${formatTanggalPanjang(sesiTerpilih.tanggal)}) dihapus beserta kehadirannya.`,
      );
      await muatDaftarSesi(null);
    } catch (e: unknown) {
      setPesanSesi(
        e instanceof Error ? e.message : "Gagal menghapus sesi olahraga.",
      );
    } finally {
      setSibukSesi(false);
    }
  }

  async function tanganiSimpan() {
    setPesanSimpan(null);
    if (memuatKehadiran || galatKehadiran) return;
    if (!sesiTerpilih) {
      setPesanSimpan("Pilih dulu sesi olahraganya.");
      return;
    }
    const entri = Object.entries(beda).map(([santriId, status]) => ({
      santriId,
      status,
    }));
    if (entri.length === 0) {
      setPesanSimpan(
        "Belum ada perubahan status untuk disimpan.",
      );
      return;
    }
    setSedangMenyimpan(true);
    try {
      const hasil = await simpanKehadiranSesi(sesiTerpilih.id, entri);
      hapus(akun, "olahraga", sesiTerpilih.id);
      setSiap(null);
      setAsal(pilihan);
      setPesanSimpan(
        `Tersimpan: kehadiran ${hasil.data.tersimpan} santri untuk sesi ${formatTanggalPanjang(sesiTerpilih.tanggal)}.` +
          (hasil.data.dilewatiAnakSendiri > 0
            ? " Kehadiran anak Anda sendiri dilewati — perlu diisi pengajar lain."
            : "") +
          (hasil.sumberContoh
            ? " (Data contoh — tersimpan sementara, hilang saat halaman dimuat ulang penuh.)"
            : ""),
      );
      await muatDaftarSesi(sesiTerpilih.id);
      await muatKehadiran(sesiTerpilih.id);
    } catch (e: unknown) {
      setPesanSimpan(
        e instanceof Error ? e.message : "Gagal menyimpan kehadiran olahraga.",
      );
    } finally {
      setSedangMenyimpan(false);
    }
  }

  return (
    <div className={ui.root}>
      {sumberContoh && (
        <PenandaTahap teks="DATA CONTOH · FIKSI — env Supabase belum terisi" />
      )}
      <header className="master-modul-hero"><div><h1 className="judul-halaman">Olahraga</h1>
      <p className="subjudul">
        Sesi olahraga Ahad dan Kamis pagi: buat sesi dan isi kehadiran per
        santri.
      </p></div></header>

      {galatMuat && (
        <KartuGalat pesan={galatMuat} onCobaLagi={() => void muatAwal()} />
      )}

      <nav className={ui.quick} aria-label="Bagian olahraga">
        {!pantauanAdmin && profil && <a href="#buat-sesi">Buat sesi</a>}
        <a href="#daftar-sesi">Daftar sesi</a>
        {sesiTerpilih && <a href="#kehadiran-sesi">Kehadiran sesi</a>}
      </nav>
      {/* ------------ Buat sesi baru ------------ */}
      <section className="kartu olahraga-bagian" id="buat-sesi">
        <h2>Buat sesi baru</h2>
        {profil === null ? <p role="status">Memuat profil…</p> : pantauanAdmin ? (
          <p className="catatan-pantauan" role="note">
            {pesanModePantauan(
              "pengajar hifzh, pengajar diniyyah, dan musyrif",
            )}
          </p>
        ) : (
          <div className="formulir" style={{ maxWidth: "100%" }}>
            <label>
              Tanggal sesi
              <input
                type="date"
                value={tanggalBaru}
                onChange={(e) => setTanggalBaru(e.target.value)}
              />
            </label>
            {hariBaru && (
              <p className="catatan-kaki" style={{ margin: 0 }}>
                Hari: <strong>{hariBaru.label}</strong>
                {apakahHariOlahragaRutin(tanggalBaru)
                  ? " — sesuai jadwal rutin olahraga (Ahad/Kamis pagi)."
                  : " — di luar jadwal rutin (Ahad/Kamis pagi), tetap boleh dibuat."}
              </p>
            )}
            <label>
              Kegiatan
              <input
                type="text"
                className="masukan"
                value={kegiatanBaru}
                onChange={(e) => setKegiatanBaru(e.target.value)}
                placeholder="Mis. Senam pagi & lari keliling lapangan"
              />
            </label>
            <label>
              Catatan (boleh kosong)
              <input
                type="text"
                className="masukan"
                value={catatanBaru}
                onChange={(e) => setCatatanBaru(e.target.value)}
                placeholder="Mis. Lapangan becek, pindah ke aula"
              />
            </label>
            <button
              type="button"
              className="tombol"
              onClick={tanganiBuatSesi}
              disabled={sedangMembuat}
            >
              {sedangMembuat && <Putaran />} {sedangMembuat ? "Menyimpan…" : "Buat sesi"}
            </button>
          </div>
        )}
        {pesanBuat && (
          <p className="catatan-kaki" role="status" style={{ marginTop: 10 }}>
            {pesanBuat}
          </p>
        )}
      </section>

      {/* ------------ Daftar sesi ------------ */}
      <section className="kartu olahraga-bagian" id="daftar-sesi">
        <h2>Sesi olahraga</h2>
        <FilterPeriode
          nilai={filterPeriode}
          onUbah={(v) => {
            setFilterPeriode(v);
            setBatasSesi(10);
          }}
        />
        <TombolLaporan laporan={{judul:"Daftar sesi olahraga",cakupan:labelPeriodeLaporan(filterPeriode),contoh:sumberContoh,bagian:[sesiOlahragaLaporan(sesiTerurut)]}} nonaktif={!!galatMuat||!sesiTerurut.length}/>
        {daftarSesi.length > 0 && sesiTerurut.length === 0 && (
          <div className={ui.empty}><h3>Sesi tidak ditemukan</h3><button className="tombol tombol-sekunder" onClick={() => { setFilterPeriode(SEMUA_PERIODE); setBatasSesi(10); }}>Reset periode</button></div>
        )}
        {galatMuat ? (
          <p>Data sesi belum bisa ditampilkan.</p>
        ) : daftarSesi.length === 0 ? (
          <p>
            Belum ada sesi olahraga. Buat sesi pertama lewat formulir
            &ldquo;Buat sesi baru&rdquo; di atas.
          </p>
        ) : (
          <div className="daftar-tumpuk">
            {sesiTampil.map((s) => {
              const terpilih = s.id === sesiId;
              return (
                <button
                  key={s.id}
                  type="button"
                  className="baris-daftar"
                  aria-pressed={terpilih}
                  disabled={sedangMenyimpan || sibukSesi}
                  onClick={() => {
                    setSesiId(s.id);
                    setEditSesiTerbuka(false);
                    setPesanSesi(null);
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    font: "inherit",
                    cursor: "pointer",

                  }}
                >
                  {/* Blok tanggal prototipe menggantikan ubin ikon:
                      hari kecil + angka tanggal besar. */}
                  <span className="blok-tanggal">
                    <span className="tanggal-hari">
                      {hariDariTanggal(s.tanggal).label}
                    </span>
                    <span className="tanggal-angka">
                      {new Date(`${s.tanggal}T00:00:00`).getDate()}
                    </span>
                  </span>
                  <span className="baris-teks">
                    <span className="baris-judul">{s.kegiatan}</span>
                    <span className="baris-ket">
                      {formatTanggalPanjang(s.tanggal)}
                      {s.pengisiNama ? ` · oleh ${s.pengisiNama}` : ""}
                    </span>
                    {s.catatan && (
                      <span className="baris-ket">{s.catatan}</span>
                    )}
                  </span>
                  <span
                    className="lencana lencana--hadir"
                    title="Jumlah santri hadir dari yang sudah terisi"
                  >
                    {terpilih ? "Terpilih · " : ""}{s.jumlahHadir} Hadir · {s.jumlahTelat} Telat
                    {s.jumlahTerisi > 0 ? ` / ${s.jumlahTerisi}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {sesiTerurut.length > batasSesi && (
          <p style={{ marginTop: 12 }}>
            <button
              type="button"
              className="tombol tombol-sekunder"
              onClick={() => setBatasSesi((b) => b + 10)}
            >
              Muat lebih banyak ({sesiTerurut.length - batasSesi} sesi lagi)
            </button>
          </p>
        )}
        <p className="catatan-kaki">
          Ketuk satu sesi untuk mengisi atau melihat kehadirannya di bawah. Satu
          tanggal hanya boleh punya satu sesi.
        </p>
      </section>

      {/* ------------ Kehadiran sesi terpilih ------------ */}
      {sesiTerpilih && (
        <section className="kartu olahraga-bagian" id="kehadiran-sesi">
          <h2>Kehadiran — {sesiTerpilih.kegiatan}</h2>
          <p className={ui.meta}>{formatTanggalPanjang(sesiTerpilih.tanggal)}</p>
          {memuatKehadiran && <p role="status"><Putaran ukuran={14}/> Memuat kehadiran sesi…</p>}
          {galatKehadiran && <div className={ui.context}><p className="pesan-galat" role="alert">{galatKehadiran}</p><button className="tombol tombol-sekunder" onClick={() => void muatKehadiran(sesiTerpilih.id)}>Coba lagi</button></div>}
          <div className={ui.sportStats} aria-label="Ringkasan status seluruh sesi">
            {STATUS_KEHADIRAN.map(st => <div key={st} className={`lencana--${st}`}><strong>{Object.values(pilihan).filter(v => v === st).length}</strong><span>{LABEL_STATUS[st]}</span></div>)}
          </div>
          <div className={ui.filterSummary}><span className={ui.meta}>Terisi {jumlahTerisi} dari {semuaSantri.length} santri</span></div>
          <progress className={ui.progress} max={Math.max(1,semuaSantri.length)} value={jumlahTerisi} aria-label="Progres pengisian kehadiran"/>
          {pesanSesi && (
            <p className="catatan-kaki" role="status">
              {pesanSesi}
            </p>
          )}
          {bolehKelolaSesi(sesiTerpilih) && !editSesiTerbuka && (
            <div className={ui.actions}>
              <button
                type="button"
                className="tombol tombol-kecil tombol-sekunder"
                onClick={mulaiUbahSesi}
              >
                Ubah sesi
              </button>
              <button
                type="button"
                className={`tombol tombol-sekunder ${ui.danger}`}
                onClick={() => void tanganiHapusSesi()}
                disabled={sibukSesi}
              >
                Hapus sesi
              </button>
            </div>
          )}
          {bolehKelolaSesi(sesiTerpilih) && editSesiTerbuka && (
            <div className="formulir" style={{ maxWidth: "100%" }}>
              <label>
                Tanggal sesi
                <input
                  type="date"
                  value={eTanggal}
                  onChange={(e) => setETanggal(e.target.value)}
                />
              </label>
              {eTanggal && (
                <p className="catatan-kaki" style={{ margin: 0 }}>
                  Hari: <strong>{hariDariTanggal(eTanggal).label}</strong>
                </p>
              )}
              <label>
                Kegiatan
                <input
                  type="text"
                  className="masukan"
                  value={eKegiatan}
                  onChange={(e) => setEKegiatan(e.target.value)}
                />
              </label>
              <label>
                Catatan (boleh kosong)
                <input
                  type="text"
                  className="masukan"
                  value={eCatatan}
                  onChange={(e) => setECatatan(e.target.value)}
                />
              </label>
              <div className={ui.actions}>
                <button
                  type="button"
                  className="tombol tombol-kecil"
                  onClick={() => void tanganiSimpanUbahSesi()}
                  disabled={sibukSesi}
                >
                  {sibukSesi && <Putaran />} {sibukSesi ? "Menyimpan…" : "Simpan perubahan"}
                </button>
                <button
                  type="button"
                  className="tombol tombol-kecil tombol-sekunder"
                  onClick={() => setEditSesiTerbuka(false)}
                >
                  Batal
                </button>
              </div>
            </div>
          )}
          <div className="formulir" style={{ maxWidth: "100%" }}>
            <label>
              Tampilkan kelas
              <select
                className="masukan"
                value={filterKelas}
                onChange={(e) => setFilterKelas(e.target.value)}
              >
                <option value="semua">Semua kelas</option>
                {[1, 2, 3].map((t) => (
                  <option key={t} value={t}>
                    Kelas {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <TombolLaporan saring laporan={{judul:"Kehadiran olahraga "+sesiTerpilih.kegiatan,cakupan:sesiTerpilih.tanggal+" · "+(filterKelas==="semua"?"Semua kelas berizin":"Kelas "+filterKelas),contoh:sumberContoh,bagian:[hadirOlahragaLaporan(Object.entries(pilihan).map(([santriId,status])=>({id:santriId,santriId,status})),santriTampil)]}} muat={async()=>{const h=await ambilKehadiranSesi(sesiTerpilih.id);return {judul:"Kehadiran olahraga "+sesiTerpilih.kegiatan,cakupan:sesiTerpilih.tanggal+" · "+(filterKelas==="semua"?"Semua kelas berizin":"Kelas "+filterKelas),contoh:h.sumberContoh,catatan:"Hanya kehadiran tersimpan.",bagian:[hadirOlahragaLaporan(h.data,santriTampil)]}}} nonaktif={memuatKehadiran||!!galatKehadiran}/>
          <div className={ui.students}>
            {santriTampil.map((s) => (
              <div
                key={s.id}
                className={ui.student}
              >
                <div className={ui.studentHead}>
                  <AvatarInisial nama={s.nama} ukuran="kecil" />
                  <div><strong>{s.nama}</strong><p className={ui.meta}>{s.kelasNama}{s.nis ? ` · NIS ${s.nis}` : ""}</p></div>
                </div>
                {pantauanAdmin ? (
                  <div className={ui.attendanceReadOnly}>
                    {pilihan[s.id] ? (
                      <>
                        <span
                          className={`lencana lencana--besar lencana--${pilihan[s.id]}`}
                        >
                          {LABEL_STATUS[pilihan[s.id]]}
                        </span>
                        <span
                          style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}
                        >
                          Tersimpan
                        </span>
                      </>
                    ) : (
                      <span
                        style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}
                      >
                        Belum diisi
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                  <PilihStatusRingkas
                    label={`Status kehadiran olahraga ${s.nama}`}
                    nilai={pilihan[s.id]}
                    nonaktif={memuatKehadiran || !!galatKehadiran || sedangMenyimpan}
                    onUbah={(st) => setPilihan((lama) => ({ ...lama, [s.id]: st }))}
                  />
                  <div
                    className="pil-status-grup"
                    role="group"
                    aria-label={`Status kehadiran olahraga ${s.nama}`}
                  >
                    {STATUS_KEHADIRAN.map((st) => {
                      const aktif = pilihan[s.id] === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          className={`pil-status pil-status--${st}`}
                          aria-pressed={aktif}
                          title={LABEL_STATUS[st]}
                          aria-label={LABEL_STATUS[st]}
                          disabled={memuatKehadiran || !!galatKehadiran || sedangMenyimpan}
                          onClick={() =>
                            setPilihan((lama) => ({ ...lama, [s.id]: st }))
                          }
                        >
                          <strong>{SINGKATAN_STATUS[st]}</strong><span className="pil-status-label">{LABEL_STATUS[st]}</span>
                        </button>
                      );
                    })}
                  </div>
                  </>
                )}
              </div>
            ))}
            {santriTampil.length === 0 && (
              <p>Belum ada santri pada pilihan kelas ini.</p>
            )}
          </div>

          {!pantauanAdmin && (
            <>
              <div className="bilah-aksi">
                <button
                  type="button"
                  className="tombol tombol-hantu"
                  disabled={memuatKehadiran || !!galatKehadiran || sedangMenyimpan}
                  onClick={() =>
                    setPilihan((lama) =>
                      isiKosongSebagaiHadir(
                        lama,
                        santriTampil.map((s) => s.id),
                      ),
                    )
                  }
                >
                  Isi yang kosong sebagai Hadir
                </button>
                <button
                  type="button"
                  className={`tombol tombol-sekunder ${ui.danger}`}
                  disabled={memuatKehadiran || !!galatKehadiran || sedangMenyimpan}
                  onClick={() => {
                    const ids = santriTampil.map((s) => s.id);
                    const tertimpa = hitungTertimpa(pilihan, ids);
                    if (
                      tertimpa > 0 &&
                      !window.confirm(
                        `${tertimpa} status yang sudah dipilih akan tertimpa menjadi Hadir. Lanjutkan?`,
                      )
                    ) {
                      return;
                    }
                    setPilihan((lama) => timpaSemuaJadiHadir(lama, ids));
                  }}
                >
                  Timpa semua jadi Hadir
                </button>
              </div>
              <div className={ui.save}>
                <button
                  type="button"
                  className="tombol"
                  onClick={tanganiSimpan}
                  disabled={sedangMenyimpan || jumlahBerubah === 0 || memuatKehadiran || !!galatKehadiran}
                >
                  {sedangMenyimpan && <Putaran />} {sedangMenyimpan
                    ? "Menyimpan…"
                    : `Simpan kehadiran · ${jumlahBerubah} perubahan`}
                </button>
              </div>
              <p className="catatan-kaki" style={{ marginTop: 8 }}>
                {filterKelas === "semua"
                  ? "Tombol Simpan mengirim perubahan status pada sesi ini."
                  : `Tombol Simpan mengirim perubahan status pada sesi ini (${jumlahBerubah} santri), termasuk santri di luar filter kelas yang sedang tampil — filter hanya membatasi tampilan, bukan cakupan simpan.`}
              </p>
            </>
          )}
          {pesanDraf && <p className="catatan-kaki" role="status">{pesanDraf}</p>}
          {pesanSimpan && (
            <p className="catatan-kaki" role="status" style={{ marginTop: 10 }}>
              {pesanSimpan}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
