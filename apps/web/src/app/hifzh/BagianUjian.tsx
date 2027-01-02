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
  const [kotor, setKotor] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);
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

  // Rekap selalu mencakup setoran yang sudah ada di database.
  const juzInput = keAngka(juz);
  const barisJuzIni = baris.find(b => b.juz === juzInput) ?? null;
  const riwayat = barisJuzIni?.setoran ?? [];
  const diganti = editIndex === null ? undefined : riwayat[editIndex];
  const hitungHalaman = (a: number, b: number) => a >= 1 && b >= a ? b - a + 1 : 0;
  const rgN = (barisJuzIni?.rg ?? 0) - (diganti?.rg ?? 0) + setoran.reduce((j, x) => j + Math.max(0, keAngka(x.rg)), 0);
  const kkN = (barisJuzIni?.kk ?? 0) - (diganti?.kk ?? 0) + setoran.reduce((j, x) => j + Math.max(0, keAngka(x.kk)), 0);
  const kbN = (barisJuzIni?.kb ?? 0) - (diganti?.kb ?? 0) + setoran.reduce((j, x) => j + Math.max(0, keAngka(x.kb)), 0);
  const halamanN = (barisJuzIni?.halaman ?? 0) - (diganti ? hitungHalaman(diganti.halamanAwal,diganti.halamanAkhir) : 0)
    + setoran.reduce((j,x) => j + hitungHalaman(keAngka(x.halamanAwal),keAngka(x.halamanAkhir)),0);
  const ubahSetoran = (i: number, ubah: Partial<SetoranIsi>) => {
    setKotor(true);
    setSetoran(lama => lama.map((x,j) => j===i ? {...x,...ubah} : x));
  };
  const hasilLive = hasilUjian(rgN, kkN, kbN);
  const kbKonversiLive = kbKonversi(rgN, kkN, kbN);

  function mulaiJuz(v: string) {
    const akhir = baris.find(b => b.juz === keAngka(v))?.setoran?.at(-1)?.halamanAkhir;
    setJuz(v); setEditIndex(null); setKotor(false);
    setSetoran([{ ...SETORAN_KOSONG, halamanAwal: akhir ? String(akhir + 1) : "" }]);
    setRalat(null);
  }

  async function pindahJuz(v: string) {
    if (kunciKirim.current || v === juz) return;
    if (kotor && !(await tanganiKirim())) return;
    mulaiJuz(v);
  }

  function mulaiEdit(i: number) {
    if (mengirim || kotor) return;
    const x = riwayat[i];
    if (!x) return;
    setEditIndex(i); setKotor(false); setPesan(null);
    setSetoran([{halamanAwal:String(x.halamanAwal),halamanAkhir:String(x.halamanAkhir),rg:String(x.rg),kk:String(x.kk),kb:String(x.kb)}]);
  }

  const ringkasan = useMemo(() => {
    if (baris.length === 0) return null;
    const totalHalaman = baris.reduce((j, b) => j + b.halaman, 0);
    return `${baris.length} juz terisi · total ${totalHalaman} halaman`;
  }, [baris]);

  async function tanganiKirim(e?: React.FormEvent): Promise<boolean> {
    e?.preventDefault();
    if (kunciKirim.current || memuat || gagalMuat) return false;
    setRalat(null);
    setPesan(null);
    if (!semesterId) {
      setRalat("Pilih semester terlebih dahulu.");
      return false;
    }
    if (!santriTerpilih) {
      setRalat("Pilih santri dulu sebelum menyimpan baris ujian.");
      return false;
    }
    const juzN = keAngka(juz);
    if (juzN < 1 || juzN > 30) {
      setRalat("Juz harus antara 1 sampai 30.");
      return false;
    }
    for (let i = 0; i < setoran.length; i++) {
      const a = keAngka(setoran[i].halamanAwal), b = keAngka(setoran[i].halamanAkhir);
      if (a < 1 || b < a || [setoran[i].halamanAwal,setoran[i].halamanAkhir,setoran[i].rg,setoran[i].kk,setoran[i].kb].some(v=>v.trim()==="" || !Number.isInteger(Number(v)) || Number(v)<0)) {
        setRalat(`Setoran ${i + 1}: isi halaman awal dan halaman akhir (akhir tidak boleh sebelum awal).`);
        return false;
      }
    }
    const baru = setoran.map((x) => ({
        halamanAwal: keAngka(x.halamanAwal), halamanAkhir: keAngka(x.halamanAkhir),
        rg: Math.max(0, keAngka(x.rg)), kk: Math.max(0, keAngka(x.kk)), kb: Math.max(0, keAngka(x.kb)),
    }));
    const rincian = editIndex === null ? [...riwayat, ...baru] : riwayat.map((x,i)=>i===editIndex?baru[0]:x);
    const masukan = {
      santriId: santriTerpilih.id,
      juz: juzN,
      halaman: halamanN,
      rg: rgN,
      kk: kkN,
      kb: kbN,
      setoran: rincian,
    };
    kunciKirim.current = true;
    setMengirim(true);
    try {
      const hasilSimpan = await simpanBarisUjian(
        masukan,
        semesterId,
        barisJuzIni?.id,
        barisJuzIni ?? undefined,
      );
      const barisBaru: BarisUjianHifzh = hasilSimpan.data ?? {
        id: `lokal-ujian-${santriTerpilih.id}-${juzN}`,
        ...masukan,
        hasil: hasilUjian(masukan.rg, masukan.kk, masukan.kb),
      };
      setBaris((lama) => {
        // Satu baris per juz per santri (sama dengan UNIQUE di database):
        // rincian dan rekap lengkap untuk juz yang sama disimpan bersama.
        const tanpaJuzIni = lama.filter((b) => b.juz !== juzN);
        return [...tanpaJuzIni, barisBaru].sort((a, b) => a.juz - b.juz);
      });
      setPesan(hasilSimpan.tersimpanKeDatabase
        ? `Setoran ${editIndex === null ? rincian.length : editIndex+1} Juz ${juzN} tersimpan ke database.`
        : "Setoran tersimpan sebagai CONTOH (belum masuk database).");
      const akhir = rincian.at(-1)?.halamanAkhir;
      setSetoran([{ ...SETORAN_KOSONG, halamanAwal: akhir ? String(akhir+1) : "" }]);
      setEditIndex(null);
      setKotor(false);
      return true;
    } catch (err) {
      setRalat(
        err instanceof Error
          ? `Gagal menyimpan: ${err.message}`
          : "Gagal menyimpan baris ujian.",
      );
      return false;
    } finally {
      kunciKirim.current = false;
      setMengirim(false);
    }
  }

  return (
    <div>
      <label className="formulir" style={{ ...gayaLabel, maxWidth: 420, marginBottom: 16 }}>
        Semester ujian
        <PilihCari ariaLabel="Semester ujian" disabled={mengirim} nilai={semesterId} onUbah={async(v)=>{if(kotor && !(await tanganiKirim())) return;setSemesterId(v);mulaiJuz("");setPesan(null);}} placeholder="Ketik nama semester…" opsi={[{nilai:"",label:"Pilih semester…"},...semesters.map(x=>({nilai:x.id,label:`${x.nama} · ${x.tahunAjaran}`}))]} />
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
        <PilihCari ariaLabel="Santri yang diuji" disabled={mengirim} nilai={santriId} onUbah={async(v)=>{if(kotor && !(await tanganiKirim())) return;setSantriId(v);mulaiJuz("");setPesan(null);}} placeholder={daftarSantri.length===0?"Belum ada santri":"Ketik nama santri…"} opsi={[{nilai:"",label:daftarSantri.length===0?"Belum ada santri":"Pilih santri…"},...daftarSantri.map(s=>({nilai:s.id,label:s.nama+(s.kelasTingkat?` — Kelas ${s.kelasTingkat}`:"")}))]} />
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
                          <strong>{editIndex === null ? "Setoran "+(riwayat.length+i+1) : "Ubah setoran "+(editIndex+1)}</strong>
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
        aria-label="Form ujian per juz"
      >
        <div className={styles.examFormHead}>
          <h3 className={styles.name}>Isi hasil ujian per juz</h3>
          <p className={styles.meta}>Tambahkan setoran sesuai sesi. Hasil setiap juz direkap otomatis.</p>
        </div>
        <div className={styles.examFields}>
          <label style={gayaLabel}>
            Juz
            <select aria-label="Juz" value={juz} disabled={mengirim||memuat||gagalMuat}
              onChange={e=>void pindahJuz(e.target.value)} style={gayaMasukan} required>
              <option value="">Pilih juz</option>
              {Array.from({length:30},(_,i)=><option key={i+1} value={i+1}>Juz {i+1}</option>)}
            </select>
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
              <div><dt>Setoran tersimpan</dt><dd>{riwayat.length}</dd></div>
              <div><dt>Halaman</dt><dd>{halamanN}</dd></div>
              <div><dt>KB konversi</dt><dd>{kbKonversiLive}</dd></div>
              <div><dt>RG</dt><dd>{rgN}</dd></div>
              <div><dt>KK</dt><dd>{kkN}</dd></div>
              <div><dt>KB</dt><dd>{kbN}</dd></div>
            </dl>
          </div>
        </div>
        <p className={styles.meta}>Halaman akhir menjadi penanda estafet setoran berikutnya.</p>
        {riwayat.length > 0 && <div className={styles.examHistory}>
          <h3>Setoran tersimpan · Juz {juz}</h3>
          <ol className={styles.examHistoryList}>{riwayat.map((x,i)=><li className={styles.examHistoryItem} key={i}>
            <strong>Setoran {i+1} ✓</strong> · Hal. {x.halamanAwal}–{x.halamanAkhir} · RG {x.rg} · KK {x.kk} · KB {x.kb}
            <button type="button" disabled={mengirim||kotor||memuat||gagalMuat} className="tombol tombol-kecil tombol-sekunder" onClick={()=>mulaiEdit(i)}>Ubah setoran {i+1}</button>
          </li>)}</ol>
        </div>}
        {barisJuzIni && barisJuzIni.halaman > riwayat.reduce((n,x)=>n+hitungHalaman(x.halamanAwal,x.halamanAkhir),0) &&
          <p className={styles.meta}>Rekap lama tanpa rincian tetap dihitung.</p>}
        <fieldset disabled={!juz||mengirim||memuat||gagalMuat} style={{border:0,padding:0,margin:0,minWidth:0}}>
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
        </fieldset>
        {editIndex !== null && <button type="button" className="tombol tombol-sekunder" disabled={mengirim} onClick={()=>mulaiJuz(juz)}>Batal ubah setoran</button>}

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


        <p className={styles.meta}>Tekan SIMPAN SETORAN setiap kali selesai. Setoran berikutnya siap diisi; saat mengganti juz, isian yang belum disimpan akan disimpan otomatis jika lengkap.</p>
        <button
          type="submit"
          className="tombol"
          disabled={
            mengirim || memuat || gagalMuat || !santriTerpilih || !semesterId || !juz || !kotor
          }
        >
          {mengirim && <Putaran />}{" "}
          {mengirim
            ? "Menyimpan…"
            : editIndex !== null ? "SIMPAN PERUBAHAN SETORAN" : "SIMPAN SETORAN & LANJUT"}
        </button>
      </form>}
    </div>
  );
}
