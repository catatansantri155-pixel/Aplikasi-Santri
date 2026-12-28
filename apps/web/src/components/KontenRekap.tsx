"use client";
import TombolLaporan from "@/components/TombolLaporan";
import PilihCari from "@/components/PilihCari";
import ui from "@/app/keuangan-laporan-ui.module.css";
import { rekapSantriLaporan, rekapKelasLaporan, grafikHifzhLaporan } from "@/lib/laporan-bagian";
import { bagian } from "@/lib/laporan-unduh";
import { RangkaKartu, RangkaGrafik } from "@/components/Muat";

/**
 * KontenRekap — tampilan "Rincian tabel" halaman /laporan
 * (Fase 2 audit, 3 Nov 2026: Rekap dilebur ke Laporan). Isi bekas
 * halaman Rekap — Jalur F, Tahap 2.
 * - Rekap kehadiran pekanan & semesteran: tabel per santri + ringkasan
 *   per kelas (jumlah H/S/I/A/T dan persen hadir), dari view
 *   rekap_kehadiran_pekanan / rekap_kehadiran_semester lewat
 *   src/lib/data/rekap.ts.
 * - Grafik hifzh sederhana: batang bertumpuk per pekan/bulan per jenis
 *   setoran (BC/BR/TS1/TS2/TS3/TST/LM; TS lama tetap terbaca) + proporsi L vs U, digambar dengan div CSS
 *   biasa — tanpa library grafik tambahan.
 * Selama env Supabase belum terisi, semua angka adalah DATA CONTOH FIKSI
 * dan halaman menandainya dengan jelas.
 *
 * Gerbang jenis sesi (perintah user 21 Nov 2026): rekap kini per jenis
 * sesi. Pengajar hanya menerima baris sesi miliknya (disaring di
 * lapisan data lewat view per sesi_jenis); bagian grafik hifzh tidak
 * dirender untuk pengajar diniyyah. Admin/musyrif/wali tetap melihat
 * semua, dengan pemisah Semua/Hifzh/Diniyyah/Ekstrakurikuler agar tidak tercampur.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import PenandaTahap from "@/components/PenandaTahap";
import {
  ambilAgregatGrafikHifzh,
  ambilRekapPekanan,
  ambilRekapSemester,
  ringkasPerKelas,
  type AgregatGrafikHifzh,
  type BarisGrafikHifzh,
  type BarisRekapPekanan,
  type BarisRekapSemester,
  type RekapSantriInti,
} from "@/lib/data/rekap";
import { SEMUA_JENIS_SETORAN, type JenisSetoran } from "@/lib/hifzh";
import { ambilProfilLogin } from "@/lib/sesi";
import { daftarSesiUntukPeran, sesiBolehDilihat } from "@/lib/akses";
import {
  LABEL_SESI,
  type SesiKehadiran,
} from "@/lib/data/kehadiran";
import type { Peran } from "@/lib/peran";

type ModeRekap = "pekanan" | "semesteran";
type ModeGrafik = "mingguan" | "bulanan";
type SaringSesi = "semua" | SesiKehadiran;

/* Gaya tabel setempat (globals.css belum punya kelas tabel; pola yang
   sama dipakai halaman Hifzh di src/app/hifzh/gaya.ts). */
/* Tabel MUAT lebar layar (tanpa minWidth & tanpa gulir horizontal —
   syarat keras arah UI UNPIX); sel dirampingkan agar kolom inti
   muat di layar sempit dan teks keterangan membungkus. */
const gayaTabel: CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: "calc(12px * var(--skala-teks, 1))",
};
const gayaSelKepala: CSSProperties = {
  textAlign: "left",
  padding: "7px 6px",
  borderBottom: "2px solid var(--garis)",
  color: "var(--teks-redup)",
  fontSize: 12,
};
const gayaSelKepalaAngka: CSSProperties = {
  ...gayaSelKepala,
  textAlign: "center",
};
const gayaSel: CSSProperties = {
  padding: "7px 6px",
  borderBottom: "1px solid var(--garis)",
  verticalAlign: "top",
};
const gayaSelAngka: CSSProperties = { ...gayaSel, textAlign: "center" };

const WARNA_JENIS: Record<JenisSetoran, string> = {
  BC: "var(--biru-buku)",
  BR: "var(--hijau-kop)",
  TS: "var(--emas)",
  TS1: "var(--emas-muda)",
  TS2: "var(--emas)",
  TS3: "var(--emas-gelap)",
  TST: "var(--biru-terang)",
  LM: "var(--hijau-logo)",
};

function formatTanggal(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function labelBulan(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
}

function formatPersen(n: number): string {
  return `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
}

/* Tombol mode kini memakai kelas bersama .segmen (globals.css). */

/** Kelompokkan sel grafik per periode, urut kronologis (tertua di atas). */
function kelompokkanPeriode(
  baris: BarisGrafikHifzh[],
): { periodeMulai: string; sel: BarisGrafikHifzh[] }[] {
  const peta = new Map<string, BarisGrafikHifzh[]>();
  for (const b of baris) {
    const ada = peta.get(b.periodeMulai) ?? [];
    ada.push(b);
    peta.set(b.periodeMulai, ada);
  }
  return [...peta.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([periodeMulai, sel]) => ({ periodeMulai, sel }));
}

function GrafikPeriode({
  data,
  mode,
}: {
  data: BarisGrafikHifzh[];
  mode: ModeGrafik;
}) {
  const kelompok = useMemo(() => kelompokkanPeriode(data), [data]);
  if (kelompok.length === 0) {
    return <p>Belum ada data setoran hifzh pada rentang ini.</p>;
  }
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {kelompok.map(({ periodeMulai, sel }) => {
        const totalSetoran = sel.reduce((j, s) => j + s.jumlahSetoran, 0);
        const totalHalaman = sel.reduce((j, s) => j + s.totalHalaman, 0);
        const totalL = sel.reduce((j, s) => j + s.jumlahL, 0);
        const totalU = sel.reduce((j, s) => j + s.jumlahU, 0);
        const totalLU = totalL + totalU;
        const persenL = totalLU > 0 ? (totalL / totalLU) * 100 : 0;
        return (
          <div key={periodeMulai}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                flexWrap: "wrap",
                marginBottom: 6,
              }}
            >
              <strong>
                {mode === "mingguan"
                  ? `Pekan mulai ${formatTanggal(periodeMulai)}`
                  : labelBulan(periodeMulai)}
              </strong>
              <span style={{ color: "var(--teks-redup)", fontSize: "calc(12px * var(--skala-teks, 1))" }}>
                {totalSetoran} setoran · {totalHalaman} halaman
              </span>
            </div>
            {/* Batang bertumpuk per jenis setoran */}
            <div
              role="img"
              aria-label={`Setoran per jenis: ${sel
                .map((s) => `${s.jenis} ${s.jumlahSetoran}`)
                .join(", ")}`}
              style={{
                display: "flex",
                height: 18,
                borderRadius: 8,
                overflow: "hidden",
                background: "var(--hijau-muda)",
              }}
            >
              {(sel.some((x) => x.jenis === "TS")
                ? (["BC", "BR", "TS", "TS1", "TS2", "TS3", "TST", "LM"] as JenisSetoran[])
                : SEMUA_JENIS_SETORAN
              ).map((jenis) => {
                const s = sel.find((x) => x.jenis === jenis);
                if (!s || s.jumlahSetoran === 0 || totalSetoran === 0)
                  return null;
                return (
                  <div
                    key={jenis}
                    title={`${jenis}: ${s.jumlahSetoran} setoran, ${s.totalHalaman} halaman`}
                    style={{
                      width: `${(s.jumlahSetoran / totalSetoran) * 100}%`,
                      background: WARNA_JENIS[jenis],
                    }}
                  />
                );
              })}
            </div>
            {/* Proporsi L vs U */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginTop: 6,
              }}
            >
              <div
                role="img"
                aria-label={`Lancar ${totalL}, Ulang ${totalU}`}
                style={{
                  flex: 1,
                  display: "flex",
                  height: 8,
                  borderRadius: 999,
                  overflow: "hidden",
                  background: "#ffe7e4",
                }}
              >
                <div
                  style={{
                    width: `${persenL}%`,
                    background: "var(--hijau-kop)",
                  }}
                />
              </div>
              <span style={{ fontSize: "calc(12px * var(--skala-teks, 1))", color: "var(--teks-redup)" }}>
                L {totalL} · U {totalU} (
                {formatPersen(Math.round(persenL * 10) / 10)} Lancar)
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TabelSantri({ baris }: { baris: RekapSantriInti[] }) {
  if (baris.length === 0) {
    return <p>Belum ada baris rekap pada periode ini.</p>;
  }
  return (
    <div className="tabel-bungkus tabel-adaptif laporan-tabel rekap-tabel">
      <table style={gayaTabel}>
        <thead>
          <tr>
            <th style={gayaSelKepala}>Santri</th>
            <th style={gayaSelKepala}>Kelas</th>
            <th style={gayaSelKepalaAngka}>Hadir</th>
            <th style={gayaSelKepalaAngka}>Sakit</th>
            <th style={gayaSelKepalaAngka}>Izin</th>
            <th style={gayaSelKepalaAngka}>Alpa</th>
            <th style={gayaSelKepalaAngka}>Telat</th>
            <th style={gayaSelKepalaAngka}>Total</th>
            <th style={gayaSelKepalaAngka}>% Kehadiran</th>
          </tr>
        </thead>
        <tbody>
          {baris.map((b) => (
            <tr key={`${b.santriId}-${b.sesiJenis ?? "semua"}`}>
              <td data-label="Santri" style={gayaSel}>
                <span className="laporan-identitas-santri">
                  <strong>{b.santriNama}</strong>
                  {b.sesiJenis && <small>Sesi {LABEL_SESI[b.sesiJenis]}</small>}
                </span>
              </td>
              <td data-label="Kelas" style={gayaSel}>
                {b.kelasNama}
              </td>
              <td data-label="Hadir" style={gayaSelAngka}>
                {b.jumlahHadir}
              </td>
              <td data-label="Sakit" style={gayaSelAngka}>
                {b.jumlahSakit}
              </td>
              <td data-label="Izin" style={gayaSelAngka}>
                {b.jumlahIzin}
              </td>
              <td data-label="Alpa" style={gayaSelAngka}>
                {b.jumlahAlpa}
              </td>
              <td data-label="Telat" style={gayaSelAngka}>{b.jumlahTelat}</td>
              <td data-label="Total" style={gayaSelAngka}>
                {b.totalSesi}
              </td>
              <td
                data-label="Kehadiran"
                style={{ ...gayaSelAngka, fontWeight: 600 }}
              >
                {formatPersen(b.persenHadir)}
                <div
                  className="bilah"
                  style={{ marginTop: 5, width: "100%" }}
                  role="img"
                  aria-label={`Persentase hadir ${formatPersen(b.persenHadir)}`}
                >
                  <div
                    className="bilah-isi"
                    style={{
                      width: `${Math.min(100, Math.max(0, b.persenHadir))}%`,
                    }}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelKelas({ baris }: { baris: RekapSantriInti[] }) {
  const ringkasan = useMemo(() => ringkasPerKelas(baris), [baris]);
  if (ringkasan.length === 0) return null;
  return (
    <div className="tabel-bungkus tabel-adaptif laporan-tabel rekap-tabel">
      <table style={gayaTabel}>
        <thead>
          <tr>
            <th style={gayaSelKepala}>Kelas</th>
            <th style={gayaSelKepalaAngka}>Santri</th>
            <th style={gayaSelKepalaAngka}>Hadir</th>
            <th style={gayaSelKepalaAngka}>Sakit</th>
            <th style={gayaSelKepalaAngka}>Izin</th>
            <th style={gayaSelKepalaAngka}>Alpa</th>
            <th style={gayaSelKepalaAngka}>Telat</th>
            <th style={gayaSelKepalaAngka}>Total</th>
            <th style={gayaSelKepalaAngka}>% Kehadiran</th>
          </tr>
        </thead>
        <tbody>
          {ringkasan.map((r) => (
            <tr key={r.kelasId || r.kelasNama}>
              <td data-label="Kelas" style={gayaSel}>
                {r.kelasNama}
              </td>
              <td data-label="Santri" style={gayaSelAngka}>
                {r.jumlahSantri}
              </td>
              <td data-label="Hadir" style={gayaSelAngka}>
                {r.jumlahHadir}
              </td>
              <td data-label="Sakit" style={gayaSelAngka}>
                {r.jumlahSakit}
              </td>
              <td data-label="Izin" style={gayaSelAngka}>
                {r.jumlahIzin}
              </td>
              <td data-label="Alpa" style={gayaSelAngka}>
                {r.jumlahAlpa}
              </td>
              <td data-label="Telat" style={gayaSelAngka}>{r.jumlahTelat}</td>
              <td data-label="Total" style={gayaSelAngka}>
                {r.totalSesi}
              </td>
              <td
                data-label="Kehadiran"
                style={{ ...gayaSelAngka, fontWeight: 600 }}
              >
                {formatPersen(r.persenHadir)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Gerbang peran dipasang halaman /laporan lewat PenjagaModul modul
 * "laporan" (Fase 2 audit): semua peran yang login boleh membuka
 * Laporan; angka-angka di tabel ini berasal dari lapisan data yang
 * menghormati RLS, jadi wali hanya menerima baris anaknya sendiri.
 */
export default function KontenRekap() {
  const [pekanan, setPekanan] = useState<BarisRekapPekanan[]>([]);
  const [semesteran, setSemesteran] = useState<BarisRekapSemester[]>([]);
  const [grafik, setGrafik] = useState<AgregatGrafikHifzh>({
    mingguan: [],
    bulanan: [],
  });
  const [sumberContoh, setSumberContoh] = useState(false);
  const [modeRekap, setModeRekap] = useState<ModeRekap>("pekanan");
  const [pekanTerpilih, setPekanTerpilih] = useState<string>("");
  const [semesterTerpilih, setSemesterTerpilih] = useState<string>("");
  const [modeGrafik, setModeGrafik] = useState<ModeGrafik>("mingguan");
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  /** Peran akun yang masuk (null = mode contoh / belum pasti →
      perilaku lama: semua sesi & grafik hifzh tampil). */
  const [peran, setPeran] = useState<Peran | null>(null);
  /** Bagian grafik hifzh hanya untuk peran berhak data hifzh. */
  const [tampilGrafikHifzh, setTampilGrafikHifzh] = useState(true);
  /** Saringan sesi untuk peran bersesi ganda (admin/musyrif/wali). */
  const [saringSesi, setSaringSesi] = useState<SaringSesi>("semua");

  /* Sesi tunggal milik pengajar (pengajar terkunci ke sesinya);
     null untuk peran bersesi ganda / peran belum pasti. */
  const sesiKunci: SesiKehadiran | null =
    peran && daftarSesiUntukPeran(peran).length === 1
      ? daftarSesiUntukPeran(peran)[0]
      : null;

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat(null);
    try {
      // Peran dibaca lebih dulu: pengajar hanya memuat rekap sesi
      // miliknya, dan grafik hifzh tidak dimuat sama sekali untuk
      // pengajar diniyyah.
      const profil = await ambilProfilLogin().catch(() => null);
      const peranMasuk = profil?.peran ?? null;
      setPeran(peranMasuk);
      const sesiMilik =
        peranMasuk && daftarSesiUntukPeran(peranMasuk).length === 1
          ? daftarSesiUntukPeran(peranMasuk)[0]
          : undefined;
      const bolehGrafik =
        peranMasuk === null || sesiBolehDilihat(peranMasuk, "hifzh");
      setTampilGrafikHifzh(bolehGrafik);
      const [hasilPekan, hasilSemester, hasilGrafik] = await Promise.all([
        ambilRekapPekanan(sesiMilik),
        ambilRekapSemester(sesiMilik),
        bolehGrafik
          ? ambilAgregatGrafikHifzh()
          : Promise.resolve({
              data: { mingguan: [], bulanan: [] },
              sumberContoh: false,
            }),
      ]);
      setPekanan(hasilPekan.data);
      setSemesteran(hasilSemester.data);
      setGrafik(hasilGrafik.data);
      setSumberContoh(
        hasilPekan.sumberContoh ||
          hasilSemester.sumberContoh ||
          hasilGrafik.sumberContoh,
      );
      // Pilihan awal: pekan terakhir & semester pertama yang tersedia.
      const pekanTerakhir = hasilPekan.data.reduce<string>(
        (maks, b) => (b.pekanMulai > maks ? b.pekanMulai : maks),
        "",
      );
      setPekanTerpilih(pekanTerakhir);
      setSemesterTerpilih(hasilSemester.data[0]?.semesterId ?? "");
    } catch (e: unknown) {
      setGalat(e instanceof Error ? e.message : "Gagal memuat rekap.");
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  const daftarPekan = useMemo(
    () =>
      [...new Set(pekanan.map((b) => b.pekanMulai))].sort((a, b) =>
        b.localeCompare(a),
      ),
    [pekanan],
  );
  const daftarSemester = useMemo(() => {
    const peta = new Map<string, string>();
    for (const b of semesteran) peta.set(b.semesterId, b.semesterNama);
    return [...peta.entries()].map(([id, nama]) => ({ id, nama }));
  }, [semesteran]);

  const barisPeriode: RekapSantriInti[] =
    modeRekap === "pekanan"
      ? pekanan.filter((b) => b.pekanMulai === pekanTerpilih)
      : semesteran.filter((b) => b.semesterId === semesterTerpilih);
  /* Saringan sesi tampilan (peran bersesi ganda): baris tanpa
     sesiJenis (masa peralihan sebelum migrasi per-sesi) selalu lolos
     karena jenisnya belum terpisah di sumber data. */
  const barisAktif: RekapSantriInti[] =
    saringSesi === "semua"
      ? barisPeriode
      : barisPeriode.filter(
          (b) => b.sesiJenis === undefined || b.sesiJenis === saringSesi,
        );

  if (memuat) {
    return (
      <div role="status" aria-label="Memuat rekap">
        <RangkaKartu />
        <RangkaGrafik />
      </div>
    );
  }

  if (galat) {
    return (
      <>
        <section className="kartu">
          <h2>Data belum bisa dimuat</h2>
          <p>{galat}</p>
          <p>
            <button
              type="button"
              className="tombol tombol-sekunder"
              onClick={() => void muat()}
            >
              Coba lagi
            </button>
          </p>
        </section>
      </>
    );
  }

  return (
    <>
      {sumberContoh && (
        <PenandaTahap teks="DATA CONTOH · FIKSI — env Supabase belum terisi" />
      )}
      <section className="kartu laporan-bagian">
        <h2>Rekap kehadiran</h2>
        {/* Pemisah jenis sesi: pengajar terkunci ke sesinya (lencana
            keterangan); peran bersesi ganda mendapat pemindah
            Semua/Hifzh/Diniyyah/Ekstrakurikuler agar tabel tidak tercampur. */}
        <div
          className={ui.recapFilters}
        >
          {sesiKunci ? (
            <span className="lencana lencana--besar lencana--netral">
              Sesi {LABEL_SESI[sesiKunci]} — sesuai peran Anda
            </span>
          ) : (
            <div className="segmen" role="group" aria-label="Jenis sesi">
              <button
                type="button"
                aria-pressed={saringSesi === "semua"}
                onClick={() => setSaringSesi("semua")}
              >
                Semua sesi
              </button>
              <button
                type="button"
                aria-pressed={saringSesi === "hifzh"}
                onClick={() => setSaringSesi("hifzh")}
              >
                Hifzh
              </button>
              <button
                type="button"
                aria-pressed={saringSesi === "diniyyah"}
                onClick={() => setSaringSesi("diniyyah")}
              >
                Diniyyah
              </button>
              <button
                type="button"
                aria-pressed={saringSesi === "ekstrakurikuler"}
                onClick={() => setSaringSesi("ekstrakurikuler")}
              >
                Ekstrakurikuler
              </button>
            </div>
          )}
        </div>
        <div
          className={ui.recapFilters}
        >
          <div className="segmen" role="group" aria-label="Mode rekap">
            <button
              type="button"
              aria-pressed={modeRekap === "pekanan"}
              onClick={() => setModeRekap("pekanan")}
            >
              Pekanan
            </button>
            <button
              type="button"
              aria-pressed={modeRekap === "semesteran"}
              onClick={() => setModeRekap("semesteran")}
            >
              Semesteran
            </button>
          </div>
          {modeRekap === "pekanan" ? (
            <PilihCari ariaLabel="Pilih pekan" style={{width:"100%",minWidth:0}} nilai={pekanTerpilih} onUbah={setPekanTerpilih} placeholder="Ketik tanggal pekan…" opsi={daftarPekan.map(p=>({nilai:p,label:`Pekan mulai ${formatTanggal(p)}`}))} />
          ) : (
            <PilihCari ariaLabel="Pilih semester" style={{width:"100%",minWidth:0}} nilai={semesterTerpilih} onUbah={setSemesterTerpilih} placeholder="Ketik nama semester…" opsi={daftarSemester.map(s=>({nilai:s.id,label:s.nama}))} />
          )}
        </div>

        <TombolLaporan saring laporan={{judul:"Rekap kehadiran",cakupan:(modeRekap==="pekanan"?"Pekan mulai "+pekanTerpilih:daftarSemester.find(s=>s.id===semesterTerpilih)?.nama??"Semester terpilih")+" · "+(sesiKunci?LABEL_SESI[sesiKunci]:saringSesi==="semua"?"Semua sesi":LABEL_SESI[saringSesi]),contoh:sumberContoh,catatan:"Agregat seluruh santri yang dapat diakses akun; bukan data di luar hak akses. Persentase kehadiran = (Hadir + Telat) / total sesi.",bagian:[rekapSantriLaporan(barisAktif),rekapKelasLaporan(ringkasPerKelas(barisAktif)),bagian("Total cakupan",["Santri unik","Hadir","Sakit","Izin","Alpa","Telat","Total sesi"],[[new Set(barisAktif.map(b=>b.santriId)).size,barisAktif.reduce((n,b)=>n+b.jumlahHadir,0),barisAktif.reduce((n,b)=>n+b.jumlahSakit,0),barisAktif.reduce((n,b)=>n+b.jumlahIzin,0),barisAktif.reduce((n,b)=>n+b.jumlahAlpa,0),barisAktif.reduce((n,b)=>n+b.jumlahTelat,0),barisAktif.reduce((n,b)=>n+b.totalSesi,0)]]) ]}} nonaktif={!barisAktif.length||(!peran&&!sumberContoh)}/>
        <h3>Per santri</h3>
        <TabelSantri baris={barisAktif} />
        <h3>
          Ringkasan per kelas
        </h3>
        {barisAktif.length > 0 ? <TabelKelas baris={barisAktif} /> : <p className="catatan-kaki">Belum ada ringkasan kelas pada periode ini.</p>}
        <p className="catatan-kaki" style={{ marginTop: 10 }}>
          Persentase kehadiran = (Hadir + Telat) dibagi total sesi pada periode itu.
          {sumberContoh && " Semester yang tampil adalah semester contoh."}
        </p>
      </section>

      {tampilGrafikHifzh && (
      <section className="kartu laporan-bagian">
        <h2>Grafik perkembangan hifzh</h2>
        <div className={ui.recapFilters}>
          <div className="segmen" role="group" aria-label="Mode grafik">
            <button
              type="button"
              aria-pressed={modeGrafik === "mingguan"}
              onClick={() => setModeGrafik("mingguan")}
            >
              Mingguan
            </button>
            <button
              type="button"
              aria-pressed={modeGrafik === "bulanan"}
              onClick={() => setModeGrafik("bulanan")}
            >
              Bulanan
            </button>
          </div>
        </div>
        <TombolLaporan laporan={{judul:"Perkembangan hifzh",cakupan:modeGrafik==="mingguan"?"Mingguan":"Bulanan",contoh:sumberContoh,bagian:[grafikHifzhLaporan(grafik[modeGrafik])]}} nonaktif={!grafik[modeGrafik].length||(!peran&&!sumberContoh)}/>
        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 14,
            fontSize: "calc(12px * var(--skala-teks, 1))",
          }}
        >
          {SEMUA_JENIS_SETORAN.map((jenis) => (
            <span
              key={jenis}
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 3,
                  background: WARNA_JENIS[jenis],
                  display: "inline-block",
                }}
              />
              {jenis}
            </span>
          ))}
          <span style={{ color: "var(--teks-redup)" }}>
            BC = baca, BR = baru, TS1/TS2/TS3/TST = tes, LM = lama
          </span>
        </div>
        <GrafikPeriode
          data={modeGrafik === "mingguan" ? grafik.mingguan : grafik.bulanan}
          mode={modeGrafik}
        />
        <p className="catatan-kaki" style={{ marginTop: 12 }}>
          Batang atas menunjukkan jumlah setoran per jenis pada periode itu;
          batang tipis di bawahnya menunjukkan proporsi nilai L (Lancar, hijau)
          berbanding U (Ulang). Pada mode contoh, agregat dihitung dari setoran
          contoh modul hifzh yang jumlahnya masih sedikit.
        </p>
      </section>
      )}
    </>
  );
}
