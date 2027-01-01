"use client";
import TombolLaporan from "@/components/TombolLaporan";
import PilihCari from "@/components/PilihCari";
import { ujianHifzhLaporan } from "@/lib/laporan-bagian";

import styles from "../akademik-ui.module.css";
import { Ikon } from "@/components/Ikon";
import { PenandaMuat, Putaran } from "@/components/Muat";

/**
 * Tes Semester Hifzhul Qur'an — tabel PER JUZ (ABU_SABIQ_2.pdf).
 *
 * Satu baris per juz: Juz, Halaman, RG, KK, KB, dan Hasil yang dihitung
 * OTOMATIS oleh hasilUjian() di src/lib/hifzh.ts dari KB hasil konversi
 * bertahap: 0 = M (Mutqin), 1–2 = BS, 3–4 = B, 5–7 = C, 8–10 = K,
 * ≥ 11 = G (Goncang). Jumlah setoran sekali majelis: 2 lembar.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ambilSemesterAdmin,
  type SemesterLengkap,
  statusSemester,
} from "@/lib/data/admin";
import { LABEL_HASIL_UJIAN, hasilUjian, kbKonversi } from "@/lib/hifzh";
import {
  ambilUjianSemester,
  simpanBarisUjian,
  type BarisUjianHifzh,
  type SantriRingkas,
  type SumberData,
} from "@/lib/data/hifzh";
import {
  gayaLabel,
  gayaLencanaHasil,
  gayaMasukan,
  gayaPetunjuk,
} from "./gaya";

interface PropertiBagianUjian {
  daftarSantri: SantriRingkas[];
  sumber: SumberData;
}

/** Satu sesi setoran yang sedang diisi di formulir. */
interface SetoranIsi {
  halamanAwal: string;
  halamanAkhir: string;
  rg: string;
  kk: string;
  kb: string;
}
const SETORAN_KOSONG: SetoranIsi = { halamanAwal: "", halamanAkhir: "", rg: "0", kk: "0", kb: "0" };

/** Penghitung kesalahan: pola StepperKesalahan FormSetoran persis. */
function StepperKesalahan({ label, keterangan, nilai, onUbah }: {
  label: string; keterangan: string; nilai: string; onUbah: (teks: string) => void;
}) {
  const n = keAngka(nilai);
  return (
    <div className="baris-penilaian">
      <span className="penilaian-teks">
        <span className="penilaian-label">{label}</span>
        <span className="penilaian-ket">{keterangan}</span>
      </span>
      <span className="stepper">
        <button type="button" aria-label={`Kurangi ${label}`} disabled={n <= 0}
          onClick={() => onUbah(String(Math.max(0, n - 1)))}>−</button>
        <input type="number" min={0} inputMode="numeric" value={nilai}
          onChange={(e) => onUbah(e.target.value)} style={gayaMasukan}
          aria-label={`Jumlah ${label}`} />
        <button type="button" aria-label={`Tambah ${label}`}
          onClick={() => onUbah(String(n + 1))}>+</button>
      </span>
    </div>
  );
}

function keAngka(teks: string): number {
  const n = Number.parseInt(teks, 10);
  return Number.isFinite(n) ? n : 0;
}

export default function BagianUjian({
  daftarSantri,
  sumber,
}: PropertiBagianUjian) {
  const [semesters, setSemesters] = useState<SemesterLengkap[]>([]);
  const [semesterId, setSemesterId] = useState("");
  const [ulang, setUlang] = useState(0);
  useEffect(() => {
    let aktif = true;
    ambilSemesterAdmin()
      .then((r) => {
        if (aktif) {
          setSemesters(r.data);
          setSemesterId((lama) =>
            r.data.some((x) => x.id === lama)
              ? lama
              : ((
                  r.data.find((x) => statusSemester(x) === "berjalan") ??
                  r.data[0]
                )?.id ?? ""),
          );
        }
      })
      .catch(() => {
        if (aktif)
          setRalat("Daftar semester belum dapat dimuat. Coba muat ulang.");
      });
    return () => {
      aktif = false;
    };
  }, [ulang]);
  const [santriId, setSantriId] = useState("");
  const [baris, setBaris] = useState<BarisUjianHifzh[]>([]);
  const [gagalMuat, setGagalMuat] = useState(false);
  const [memuat, setMemuat] = useState(false);

  const [juz, setJuz] = useState("");
  const [setoran, setSetoran] = useState<SetoranIsi[]>([{ ...SETORAN_KOSONG }]);
  const [pesan, setPesan] = useState<string | null>(null);
  const [ralat, setRalat] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const kunciKirim = useRef(false);

  // Santri TIDAK dipilih otomatis (audit Fase 1, pola sama dengan
  // FormSetoran): tanpa pilihan sadar, tabel juz kosong dan tombol
  // simpan nonaktif — baris ujian tidak boleh masuk ke anak yang salah.
  const santriTerpilih = daftarSantri.find((s) => s.id === santriId) ?? null;

  useEffect(() => {
    if (!santriTerpilih || !semesterId) {
      setBaris([]);
      return;
    }
    let batal = false;
    setMemuat(true);
    setGagalMuat(false);
    setBaris([]);
    setRalat(null);
    ambilUjianSemester(santriTerpilih.id, semesterId)
      .then((hasil) => {
        if (!batal) setBaris(hasil.data);
      })
      .catch(() => {
        if (!batal) {
          setGagalMuat(true);
          setRalat("Tabel ujian belum dapat dimuat. Coba lagi.");
        }
      })
      .finally(() => {
        if (!batal) setMemuat(false);
      });
    return () => {
      batal = true;
    };
  }, [santriTerpilih, semesterId, ulang]);

  // Rekap LIVE seluruh setoran satu juz.
  const rgN = setoran.reduce((j, x) => j + Math.max(0, keAngka(x.rg)), 0);
  const kkN = setoran.reduce((j, x) => j + Math.max(0, keAngka(x.kk)), 0);
  const kbN = setoran.reduce((j, x) => j + Math.max(0, keAngka(x.kb)), 0);
  const halamanN = setoran.reduce((j, x) => {
    const a = keAngka(x.halamanAwal), b = keAngka(x.halamanAkhir);
    return j + (a >= 1 && b >= a ? b - a + 1 : 0);
  }, 0);
  const ubahSetoran = (i: number, ubah: Partial<SetoranIsi>) =>
    setSetoran((lama) => lama.map((x, j) => (j === i ? { ...x, ...ubah } : x)));
  const hasilLive = hasilUjian(rgN, kkN, kbN);
  const kbKonversiLive = kbKonversi(rgN, kkN, kbN);

  /* Baris juz yang sedang diketik nomornya, bila SUDAH ada untuk
     santri terpilih (audit Fase 3): tombol berubah menjadi
     "Perbarui Juz <n>" dan nilai lama ditampilkan, agar pengajar
     sadar ia memperbarui — bukan menambah baris baru. */
  const juzInput = keAngka(juz);
  const barisJuzIni =
    juzInput >= 1 && juzInput <= 30
      ? (baris.find((b) => b.juz === juzInput) ?? null)
      : null;

  const ringkasan = useMemo(() => {
    if (baris.length === 0) return null;
    const totalHalaman = baris.reduce((j, b) => j + b.halaman, 0);
    return `${baris.length} juz terisi · total ${totalHalaman} halaman`;
  }, [baris]);

  async function tanganiKirim(e: React.FormEvent) {
    e.preventDefault();
    if (kunciKirim.current) return;
    setRalat(null);
    setPesan(null);
    if (!semesterId) {
      setRalat("Pilih semester terlebih dahulu.");
      return;
    }
    if (!santriTerpilih) {
      setRalat("Pilih santri dulu sebelum menyimpan baris ujian.");
      return;
    }
    const juzN = keAngka(juz);
    if (juzN < 1 || juzN > 30) {
      setRalat("Juz harus antara 1 sampai 30.");
      return;
    }
    for (let i = 0; i < setoran.length; i++) {
      const a = keAngka(setoran[i].halamanAwal), b = keAngka(setoran[i].halamanAkhir);
      if (a < 1 || b < a) {
        setRalat(`Setoran ${i + 1}: isi halaman awal dan halaman akhir (akhir tidak boleh sebelum awal).`);
        return;
      }
    }
    const masukan = {
      santriId: santriTerpilih.id,
      juz: juzN,
      halaman: halamanN,
      rg: rgN,
      kk: kkN,
      kb: kbN,
      setoran: setoran.map((x) => ({
        halamanAwal: keAngka(x.halamanAwal),
        halamanAkhir: keAngka(x.halamanAkhir),
        rg: Math.max(0, keAngka(x.rg)),
        kk: Math.max(0, keAngka(x.kk)),
        kb: Math.max(0, keAngka(x.kb)),
      })),
    };
    const memperbarui = baris.some((b) => b.juz === juzN);
    kunciKirim.current = true;
    setMengirim(true);
    try {
      const hasilSimpan = await simpanBarisUjian(
        masukan,
        semesterId,
        barisJuzIni?.id,
      );
      const barisBaru: BarisUjianHifzh = hasilSimpan.data ?? {
        id: `lokal-ujian-${santriTerpilih.id}-${juzN}`,
        ...masukan,
        hasil: hasilUjian(masukan.rg, masukan.kk, masukan.kb),
      };
      setBaris((lama) => {
        // Satu baris per juz per santri (sama dengan UNIQUE di database):
        // juz yang sama menimpa baris sebelumnya.
        const tanpaJuzIni = lama.filter((b) => b.juz !== juzN);
        return [...tanpaJuzIni, barisBaru].sort((a, b) => a.juz - b.juz);
      });
      setPesan(
        hasilSimpan.tersimpanKeDatabase
          ? `Baris Juz ${juzN} ${memperbarui ? "diperbarui" : "tersimpan"} ke database.`
          : memperbarui
            ? `Baris Juz ${juzN} diperbarui pada tabel di halaman ini sebagai CONTOH (belum masuk database).`
            : `Baris Juz ${juzN} ditambahkan ke tabel di halaman ini sebagai CONTOH (belum masuk database).`,
      );
      setJuz("");
      setSetoran([{ ...SETORAN_KOSONG }]);
    } catch (err) {
      setRalat(
        err instanceof Error
          ? `Gagal menyimpan: ${err.message}`
          : "Gagal menyimpan baris ujian.",
      );
    } finally {
      kunciKirim.current = false;
      setMengirim(false);
    }
  }

  return (
    <div>
      <label className="formulir" style={{ ...gayaLabel, maxWidth: 420, marginBottom: 16 }}>
        Semester ujian
        <PilihCari ariaLabel="Semester ujian" disabled={mengirim} nilai={semesterId} onUbah={(v)=>{setSemesterId(v);setJuz("");setSetoran([{ ...SETORAN_KOSONG }]);setPesan(null);}} placeholder="Ketik nama semester…" opsi={[{nilai:"",label:"Pilih semester…"},...semesters.map(x=>({nilai:x.id,label:`${x.nama} · ${x.tahunAjaran}`}))]} />
      </label>
      {!semesters.length && (
        <p className="catatan-kaki">
          Belum ada semester tersedia. Admin dapat menambahkannya di Panel
          Admin.
        </p>
      )}
      {ralat && (
        <p className="pesan-galat" role="alert">
          {ralat}{" "}
          <button
            className="tombol tombol-sekunder"
            onClick={() => setUlang((x) => x + 1)}
          >
            Coba lagi
          </button>
        </p>
      )}
      <label className="formulir" style={{ ...gayaLabel, maxWidth: 420, marginBottom: 12 }}>
        Santri yang Diuji
        <PilihCari ariaLabel="Santri yang diuji" disabled={mengirim} nilai={santriId} onUbah={(v)=>{setSantriId(v);setJuz("");setSetoran([{ ...SETORAN_KOSONG }]);setPesan(null);}} placeholder={daftarSantri.length===0?"Belum ada santri":"Ketik nama santri…"} opsi={[{nilai:"",label:daftarSantri.length===0?"Belum ada santri":"Pilih santri…"},...daftarSantri.map(s=>({nilai:s.id,label:s.nama+(s.kelasTingkat?` — Kelas ${s.kelasTingkat}`:"")}))]} />
      </label>

      <details className={styles.help}>
        <summary>Aturan penilaian tes{sumber === "contoh" ? " (contoh)" : ""}</summary>
        <p style={gayaPetunjuk}>Hasil per juz dihitung dari KB konversi bertahap (3 RG = 1 KK, 3 KK = 1 KB). Jumlah hafalan yang disetorkan sekali majelis adalah 2 lembar.</p>
      </details>
      {ringkasan && <p className={styles.meta}>{ringkasan}</p>}
      {santriTerpilih && <TombolLaporan
        laporan={{
          judul: "Tes semester hifzh " + santriTerpilih.nama,
          cakupan: semesters.find(s => s.id === semesterId)?.nama ?? "Semester terpilih",
          contoh: sumber === "contoh",
          bagian: [],
        }}
        muat={async () => {
          const hasil = await ambilUjianSemester(santriTerpilih.id, semesterId);
          return {
            judul: "Tes semester hifzh " + santriTerpilih.nama,
            cakupan: semesters.find(s => s.id === semesterId)?.nama ?? "Semester terpilih",
            contoh: hasil.sumber === "contoh",
            bagian: [ujianHifzhLaporan(hasil.data.filter(r => r.santriId === santriTerpilih.id &&
              (!r.semesterId || r.semesterId === semesterId)), [santriTerpilih])],
          };
        }}
        nonaktif={memuat || gagalMuat || !semesterId}
      />}
      {!santriTerpilih ? (
        <div className={styles.empty}><Ikon nama="santri" ukuran={26} /><strong>Pilih santri</strong><p>Riwayat dan formulir tes per juz akan ditampilkan setelah santri dipilih.</p></div>
      ) : memuat ? (
        <PenandaMuat teks="Memuat tabel juz…" />
      ) : baris.length === 0 ? (
        <p style={gayaPetunjuk}>
          Belum ada baris juz untuk santri ini. Tambahkan lewat formulir di
          bawah.
        </p>
      ) : (
        <div className={styles.recordGrid}>
          {baris.map((b) => (
            <article key={b.id} className={styles.record}>
              <div className={styles.recordHead}>
                <div><h3>Juz {b.juz}</h3><p className={styles.meta}>Halaman {b.halaman}</p></div>
                <div className={styles.average}><span style={gayaLencanaHasil(b.hasil)}>{b.hasil}</span><span>{LABEL_HASIL_UJIAN[b.hasil]}</span></div>
              </div>
              {b.setoran && b.setoran.length > 0 && (
                <div className={styles.examHistory}>
                  <ol className={styles.examHistoryList}>
                    {b.setoran.map((x, i) => (
                      <li key={i} className={styles.examHistoryItem}>
                        <div className={styles.examHistoryHead}>
                          <strong>Setoran {i + 1}</strong>
                          <span>Hal. {x.halamanAwal}–{x.halamanAkhir}</span>
                        </div>
                        <dl className={styles.examHistoryScores}>
                          <div><dt>RG</dt><dd>{x.rg}</dd></div>
                          <div><dt>KK</dt><dd>{x.kk}</dd></div>
                          <div><dt>KB</dt><dd>{x.kb}</dd></div>
                        </dl>
                      </li>
                    ))}
                  </ol>
                  <p className={styles.meta}>Estafet terakhir: halaman <strong>{b.setoran[b.setoran.length - 1].halamanAkhir}</strong></p>
                </div>
              )}
              <dl className={styles.scoresFour}>
                <div><dt>RG</dt><dd>{b.rg}</dd></div>
                <div><dt>KK</dt><dd>{b.kk}</dd></div>
                <div><dt>KB</dt><dd>{b.kb}</dd></div>
                <div><dt>Konversi</dt><dd>{kbKonversi(b.rg, b.kk, b.kb)}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      )}

      {santriTerpilih && <form
        onSubmit={tanganiKirim}
        className={`form-ujian ${styles.examForm}`}
      >
        <div className={styles.examFormHead}>
          <h3 className={styles.name}>Isi hasil ujian per juz</h3>
          <p className={styles.meta}>Tambahkan setoran sesuai sesi. Hasil setiap juz direkap otomatis.</p>
        </div>
        <div className={styles.examFields}>
          <label style={gayaLabel}>
            Juz
            <input type="number" min={1} max={30} inputMode="numeric" value={juz}
              onChange={(e) => setJuz(e.target.value)} style={gayaMasukan} required />
          </label>
          <div className={styles.examResult} aria-live="polite" aria-atomic="true">
            <div className={styles.examResultHead}>
              <span>Hasil rekap (otomatis)</span>
              <span className={styles.examGrade}>
                <span style={gayaLencanaHasil(hasilLive)}>{hasilLive}</span>
                <strong>{LABEL_HASIL_UJIAN[hasilLive]}</strong>
              </span>
            </div>
            <dl className={styles.examMetrics}>
              <div><dt>Setoran</dt><dd>{setoran.length}</dd></div>
              <div><dt>Halaman</dt><dd>{halamanN}</dd></div>
              <div><dt>KB konversi</dt><dd>{kbKonversiLive}</dd></div>
              <div><dt>RG</dt><dd>{rgN}</dd></div>
              <div><dt>KK</dt><dd>{kkN}</dd></div>
              <div><dt>KB</dt><dd>{kbN}</dd></div>
            </dl>
          </div>
        </div>
        <p className={styles.meta}>Halaman akhir menjadi penanda estafet setoran berikutnya.</p>
        {setoran.map((x, i) => (
          /* Kartu + baris penilaian persis pola FormSetoran asli
             (kartu-penilaian/baris-penilaian), bukan fieldset baru. */
          <div key={i} className={`kartu-penilaian ${styles.examSetoran}`}>
            <div className={styles.examSetoranHead}>
              <strong>Setoran {i + 1}</strong>
              {setoran.length > 1 && (
                <button type="button" className={`tombol tombol-kecil tombol-sekunder ${styles.danger}`}
                  aria-label={`Hapus setoran ${i + 1}`}
                  onClick={() => setSetoran((lama) => lama.filter((_, j) => j !== i))}>
                  <Ikon nama="hapus" ukuran={16} /> Hapus
                </button>
              )}
            </div>
            <div className={styles.examPages}>
              <label style={gayaLabel}>
                Halaman awal
                <input type="number" min={1} inputMode="numeric" value={x.halamanAwal}
                  onChange={(e) => ubahSetoran(i, { halamanAwal: e.target.value })}
                  style={gayaMasukan} required />
              </label>
              <label style={gayaLabel}>
                Halaman akhir
                <input type="number" min={1} inputMode="numeric" value={x.halamanAkhir}
                  onChange={(e) => ubahSetoran(i, { halamanAkhir: e.target.value })}
                  style={gayaMasukan} required />
              </label>
            </div>
            <StepperKesalahan label="RG · Ragu" keterangan="Mandiri atau diingatkan 1×" nilai={x.rg}
              onUbah={(v) => ubahSetoran(i, { rg: v })} />
            <StepperKesalahan label="KK · Kesalahan kecil" keterangan="Diingatkan minimal 2×" nilai={x.kk}
              onUbah={(v) => ubahSetoran(i, { kk: v })} />
            <StepperKesalahan label="KB · Kesalahan besar" keterangan="Belum membaik setelah 3×" nilai={x.kb}
              onUbah={(v) => ubahSetoran(i, { kb: v })} />
          </div>
        ))}
        <button type="button" className={`tombol tombol-sekunder ${styles.examAdd}`}
          onClick={() => setSetoran((lama) => [...lama, {
            ...SETORAN_KOSONG,
            halamanAwal: lama.length && keAngka(lama[lama.length - 1].halamanAkhir) >= 1
              ? String(keAngka(lama[lama.length - 1].halamanAkhir) + 1) : "",
          }])}>
          + Tambah setoran
        </button>

        {pesan && (
          <p
            role="status"
            className={styles.examFeedback}
          >
            {pesan}
          </p>
        )}

        <p style={{ ...gayaPetunjuk, margin: 0 }}>
          {santriTerpilih ? (
            <>
              Santri terpilih:{" "}
              <strong>
                {santriTerpilih.nama}
                {santriTerpilih.kelasTingkat
                  ? ` — Kelas ${santriTerpilih.kelasTingkat}`
                  : ""}
              </strong>
            </>
          ) : (
            "Pilih santri terlebih dahulu — baris ujian tidak akan tersimpan sebelum santri dipilih."
          )}
        </p>

        {ralat && <p role="alert" className="pesan-galat">{ralat}</p>}
        {barisJuzIni && (
          <p style={{ ...gayaPetunjuk, margin: 0 }} aria-live="polite">
            Baris Juz {barisJuzIni.juz} sudah ada untuk santri ini: halaman{" "}
            {barisJuzIni.halaman} · RG {barisJuzIni.rg} · KK {barisJuzIni.kk} ·
            KB {barisJuzIni.kb} · hasil {barisJuzIni.hasil} (
            {LABEL_HASIL_UJIAN[barisJuzIni.hasil]}). Menyimpan akan memperbarui
            baris tersebut.
          </p>
        )}

        <p className={styles.meta}>Tekan SIMPAN untuk mencatat hasil juz ini. Setelah berhasil, Anda dapat mengisi juz berikutnya.</p>
        <button
          type="submit"
          className="tombol"
          disabled={
            mengirim || memuat || gagalMuat || !santriTerpilih || !semesterId
          }
        >
          {mengirim && <Putaran />}{" "}
          {mengirim
            ? "Menyimpan…"
            : barisJuzIni
              ? `SIMPAN Perubahan Juz ${barisJuzIni.juz}`
              : "SIMPAN HASIL UJIAN"}
        </button>
      </form>}
    </div>
  );
}
