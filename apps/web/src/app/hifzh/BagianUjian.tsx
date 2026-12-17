"use client";
import TombolLaporan from "@/components/TombolLaporan";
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
import { useEffect, useMemo, useState } from "react";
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
  gayaKisiTiga,
  gayaLabel,
  gayaLencanaHasil,
  gayaMasukan,
  gayaPetunjuk,
} from "./gaya";

interface PropertiBagianUjian {
  daftarSantri: SantriRingkas[];
  sumber: SumberData;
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
  const [halaman, setHalaman] = useState("");
  const [rg, setRg] = useState("0");
  const [kk, setKk] = useState("0");
  const [kb, setKb] = useState("0");
  const [pesan, setPesan] = useState<string | null>(null);
  const [ralat, setRalat] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);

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

  // Pratinjau hasil LIVE untuk baris yang sedang diisi.
  const rgN = Math.max(0, keAngka(rg));
  const kkN = Math.max(0, keAngka(kk));
  const kbN = Math.max(0, keAngka(kb));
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
    const halamanN = keAngka(halaman);
    if (juzN < 1 || juzN > 30) {
      setRalat("Juz harus antara 1 sampai 30.");
      return;
    }
    if (halamanN < 1) {
      setRalat("Halaman harus diisi (angka mulai dari 1).");
      return;
    }
    const masukan = {
      santriId: santriTerpilih.id,
      juz: juzN,
      halaman: halamanN,
      rg: rgN,
      kk: kkN,
      kb: kbN,
    };
    const memperbarui = baris.some((b) => b.juz === juzN);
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
      setHalaman("");
      setRg("0");
      setKk("0");
      setKb("0");
    } catch (err) {
      setRalat(
        err instanceof Error
          ? `Gagal menyimpan: ${err.message}`
          : "Gagal menyimpan baris ujian.",
      );
    } finally {
      setMengirim(false);
    }
  }

  return (
    <div>
      <label style={{ ...gayaLabel, maxWidth: 420, marginBottom: 16 }}>
        Semester ujian
        <select
          disabled={mengirim}
          value={semesterId}
          onChange={(e) => {
            setSemesterId(e.target.value);
            setJuz("");
            setHalaman("");
            setRg("0");
            setKk("0");
            setKb("0");
            setPesan(null);
          }}
          style={gayaMasukan}
        >
          <option value="">Pilih semester…</option>
          {semesters.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nama} · {x.tahunAjaran}
            </option>
          ))}
        </select>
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
      <label style={{ ...gayaLabel, maxWidth: 420, marginBottom: 12 }}>
        Santri yang Diuji
        <select
          value={santriId}
          disabled={mengirim}
          onChange={(e) => setSantriId(e.target.value)}
          style={gayaMasukan}
        >
          <option value="">
            {daftarSantri.length === 0 ? "Belum ada santri" : "Pilih santri…"}
          </option>
          {daftarSantri.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nama}
              {s.kelasTingkat ? ` — Kelas ${s.kelasTingkat}` : ""}
            </option>
          ))}
        </select>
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
        className="form-ujian"
        style={{ display: "grid", gap: 16, marginTop: 20 }}
      >
        <h3 className={styles.name}>Isi hasil ujian per juz</h3>
        <div className={styles.examFields}>
          <label style={gayaLabel}>
            Juz
            <input
              type="number"
              min={1}
              max={30}
              inputMode="numeric"
              value={juz}
              onChange={(e) => setJuz(e.target.value)}
              style={gayaMasukan}
              required
            />
          </label>
          <label style={gayaLabel}>
            Halaman
            <input
              type="number"
              min={1}
              inputMode="numeric"
              value={halaman}
              onChange={(e) => setHalaman(e.target.value)}
              style={gayaMasukan}
              required
            />
          </label>
          <div className={styles.examResult} style={gayaLabel}>
            Hasil (otomatis)
            <span
              style={{
                display: "flex",
                alignItems: "center",
                minHeight: "var(--tinggi-sentuh)",
              }}
              aria-live="polite"
            >
              <span style={gayaLencanaHasil(hasilLive)}>{hasilLive}</span>
              <span style={{ ...gayaPetunjuk, marginLeft: 8 }}>
                {LABEL_HASIL_UJIAN[hasilLive]} · KB konversi {kbKonversiLive}
              </span>
            </span>
          </div>
        </div>
        <div style={gayaKisiTiga}>
          <label style={gayaLabel}>
            RG
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={rg}
              onChange={(e) => setRg(e.target.value)}
              style={gayaMasukan}
            />
          </label>
          <label style={gayaLabel}>
            KK
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={kk}
              onChange={(e) => setKk(e.target.value)}
              style={gayaMasukan}
            />
          </label>
          <label style={gayaLabel}>
            KB
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={kb}
              onChange={(e) => setKb(e.target.value)}
              style={gayaMasukan}
            />
          </label>
        </div>

        {pesan && (
          <p
            role="status"
            style={{ margin: 0, color: "var(--hijau-gelap)", fontSize: 14 }}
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

        {barisJuzIni && (
          <p style={{ ...gayaPetunjuk, margin: 0 }} aria-live="polite">
            Baris Juz {barisJuzIni.juz} sudah ada untuk santri ini: halaman{" "}
            {barisJuzIni.halaman} · RG {barisJuzIni.rg} · KK {barisJuzIni.kk} ·
            KB {barisJuzIni.kb} · hasil {barisJuzIni.hasil} (
            {LABEL_HASIL_UJIAN[barisJuzIni.hasil]}). Menyimpan akan memperbarui
            baris tersebut.
          </p>
        )}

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
              ? `Perbarui Juz ${barisJuzIni.juz}`
              : "Tambah Baris Juz"}
        </button>
      </form>}
    </div>
  );
}
