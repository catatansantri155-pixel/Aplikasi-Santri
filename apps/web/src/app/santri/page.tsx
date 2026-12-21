"use client";
import TombolLaporan from "@/components/TombolLaporan";
import { daftarSantriLaporan } from "@/lib/laporan-bagian";

import { RangkaDaftar } from "@/components/Muat";

/**
 * Halaman Daftar Santri — Jalur C, Tahap 2.
 * Dikelompokkan per Kelas 1/2/3, dengan pencarian nama santri / nama
 * ayah-wali dan chip filter kelas (audit Fase 3). Data dibaca lewat
 * lapisan data (src/lib/data/santri.ts); selama env Supabase belum
 * terisi, yang tampil adalah DATA CONTOH FIKSI dan halaman ini
 * menandainya dengan jelas.
 *
 * Untuk peran WALI judul halaman menjadi "Anak Saya" (daftarnya
 * memang hanya anaknya sendiri karena RLS), dan keadaan kosongnya
 * menjelaskan bahwa akun belum ditautkan ke santri mana pun.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import PenandaTahap from "@/components/PenandaTahap";
import AvatarInisial from "@/components/AvatarInisial";
import { Ikon } from "@/components/Ikon";
import {
  ambilSantriPerKelas,
  cariSantri,
  supabaseTerhubung,
  type Santri,
} from "@/lib/data/santri";
import { ambilProfilLogin } from "@/lib/sesi";
import { PERAN, type Peran } from "@/lib/peran";
import { usePenyaringSantri } from "./PenyaringSantri";
import gaya from "./santri.module.css";

interface Kelompok {
  kelas: { id: string; tingkat: number; nama: string };
  santri: Santri[];
}

export default function HalamanSantri() {
  const [kelompok, setKelompok] = useState<Kelompok[]>([]);
  const [sumberContoh, setSumberContoh] = useState(false);
  const { pencarian, setPencarian, filterKelas, setFilterKelas } = usePenyaringSantri();
  const inputCari = useRef<HTMLInputElement>(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  // Peran pengguna (mode Supabase) — menentukan judul "Anak Saya"
  // untuk wali. Mode contoh: tetap null, judul standar.
  const [peran, setPeran] = useState<Peran | null>(null);
  // Penanda mode contoh penautan pengajar-kelas (usulan user
  // 21 Des 2026): localStorage "santri.contohPenautanKelas"="1"
  // menampilkan daftar seperti pengajar yang tertaut diniyyah
  // Kelas 1 + hifzh Kelas 3 — hanya kedua kelas itu yang tampil.
  // Inert di produksi: hanya berlaku bersama data contoh.
  const [contohPenautan, setContohPenautan] = useState(false);
  useEffect(() => {
    try {
      setContohPenautan(
        localStorage.getItem("santri.contohPenautanKelas") === "1",
      );
    } catch {
      setContohPenautan(false);
    }
  }, []);

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat(null);
    try {
      const hasil = await ambilSantriPerKelas();
      setKelompok(hasil.data);
      setSumberContoh(hasil.sumberContoh);
    } catch (e: unknown) {
      setGalat(e instanceof Error ? e.message : "Gagal memuat data santri.");
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  useEffect(() => {
    if (!supabaseTerhubung()) return;
    let batal = false;
    ambilProfilLogin().then((p) => {
      if (!batal) setPeran(p?.peran ?? null);
    });
    return () => {
      batal = true;
    };
  }, []);

  /** Filter kelas + pencarian diterapkan ke tiap kelompok kelas. */
  const kelompokTampil = useMemo(
    () =>
      kelompok
        .filter(
          (k) =>
            !(sumberContoh && contohPenautan) ||
            k.kelas.tingkat === 1 ||
            k.kelas.tingkat === 3,
        )
        .filter(
          (k) => filterKelas === "semua" || k.kelas.tingkat === filterKelas,
        )
        .map((k) => {
          const cocokNama = new Set(cariSantri(k.santri, pencarian).map((s) => s.id));
          const kata = pencarian.trim().toLowerCase();
          return { ...k, santri: k.santri.filter((s) => cocokNama.has(s.id) || (s.nis ?? "").toLowerCase().includes(kata)) };
        })
        .filter((k) => k.santri.length > 0),
    [kelompok, pencarian, filterKelas, sumberContoh, contohPenautan],
  );

  const totalTampil = kelompokTampil.reduce((n, k) => n + k.santri.length, 0);
  const totalSemua = kelompok
    .filter(
      (k) =>
        !(sumberContoh && contohPenautan) ||
        k.kelas.tingkat === 1 ||
        k.kelas.tingkat === 3,
    )
    .reduce((n, k) => n + k.santri.length, 0);
  const apakahWali = peran === PERAN.WALI;
  const adaPenyaring = pencarian.trim() !== "" || filterKelas !== "semua";

  const resetPenyaring = () => {
    setPencarian("");
    setFilterKelas("semua");
  };

  return (
    <div className={gaya.root}>
      {sumberContoh && <PenandaTahap teks="DATA CONTOH · FIKSI — env Supabase belum terisi" />}
      {sumberContoh && contohPenautan && (
        <p className={gaya.meta} role="status">
          Contoh sesudah penautan pengajar–kelas: pengajar ini
          tertaut diniyyah Kelas 1 dan hifzh Kelas 3, jadi hanya
          santri kedua kelas itu yang tampil. Kelas 2 tidak
          terlihat olehnya.
        </p>
      )}
      <header className={gaya.heading}>
        <h1 className="judul-halaman">{apakahWali ? "Anak Saya" : "Santri"}</h1>
        <p className={gaya.meta}>
          {apakahWali
            ? memuat ? "Anak yang tertaut ke akun Anda" : `${totalSemua} anak tertaut ke akun Anda`
            : memuat ? "Daftar santri Marhalah Wustha" : `${totalSemua} santri · Marhalah Wustha`}
        </p>
      </header>

      <div className={gaya.filterPanel}>
        <div className={gaya.search}>
          <Ikon nama="cari" ukuran={20} />
          <input
            ref={inputCari}
            type="search"
            value={pencarian}
            onChange={(e) => setPencarian(e.target.value)}
            placeholder="Cari nama, wali, atau NIS"
            aria-label="Cari nama santri, nama ayah wali, atau NIS"
          />
          {pencarian && (
            <button type="button" className={gaya.clear} aria-label="Hapus teks pencarian"
              onClick={() => { setPencarian(""); inputCari.current?.focus(); }}>
              <Ikon nama="tutup" ukuran={18} />
            </button>
          )}
        </div>
        <div className={gaya.filters} role="group" aria-label="Filter kelas">
          <button type="button" aria-pressed={filterKelas === "semua"} onClick={() => setFilterKelas("semua")}>Semua</button>
          {[1, 2, 3].map((tingkat) => (
            <button key={tingkat} type="button" aria-pressed={filterKelas === tingkat} onClick={() => setFilterKelas(tingkat)}>
              Kelas {tingkat}
            </button>
          ))}
        </div>
      </div>

      {!memuat && !galat && <TombolLaporan saring laporan={{judul:apakahWali?"Daftar anak":"Daftar santri",cakupan:"Daftar sesuai pencarian dan filter kelas",contoh:sumberContoh,bagian:[daftarSantriLaporan(kelompokTampil.flatMap(k=>k.santri))]}} nonaktif={!totalTampil}/>}
      {memuat && <RangkaDaftar jumlah={6} />}
      {galat && (
        <section className={gaya.empty} role="alert">
          <Ikon nama="peringatan" ukuran={26} />
          <h2>Data belum bisa dimuat</h2>
          <p className={gaya.meta}>{galat}</p>
          <button className={gaya.secondary} type="button" onClick={() => void muat()}>Coba lagi</button>
        </section>
      )}

      {!memuat && !galat && adaPenyaring && totalTampil > 0 && (
        <div className={gaya.resultBar}>
          <p role="status">{totalTampil} santri ditemukan</p>
          <button className={gaya.textAction} type="button" onClick={resetPenyaring}>Reset filter</button>
        </div>
      )}

      {!memuat && !galat && totalTampil === 0 && (
        <section className={gaya.empty}>
          <Ikon nama={adaPenyaring ? "cari" : "santri"} ukuran={30} />
          <h2>{adaPenyaring ? "Tidak ditemukan" : apakahWali ? "Belum ada anak tertaut" : "Belum ada data santri"}</h2>
          <p className={gaya.meta} role="status">
            {adaPenyaring
              ? "Coba kata kunci lain atau reset filter kelas."
              : apakahWali
                ? "Hubungi admin pondok untuk menautkan akun Anda ke anak Anda."
                : "Belum ada santri yang terdaftar pada kelas mana pun."}
          </p>
          {adaPenyaring && <button type="button" className={gaya.secondary} onClick={resetPenyaring}>Reset pencarian dan filter</button>}
        </section>
      )}

      {!memuat && !galat && kelompokTampil.map((k) => (
        <section className={gaya.group} key={k.kelas.id} aria-labelledby={`kelas-${k.kelas.id}`}>
          <div className={gaya.groupHeader}>
            <h2 id={`kelas-${k.kelas.id}`}>{k.kelas.nama}</h2>
            <span className={gaya.meta}>{k.santri.length} santri</span>
          </div>
          <ul className={gaya.directory}>
            {k.santri.map((s) => (
              <li key={s.id}>
                <Link href={`/santri/${s.id}`} className={gaya.studentRow}>
                  <AvatarInisial nama={s.nama} ukuran="kecil" />
                  <span className={gaya.studentText}>
                    <span className={gaya.rowTitle}>{s.nama}</span>
                    <span className={gaya.meta}>Ayah/Wali: {s.namaAyahWali}</span>
                    {s.nis && <span className={gaya.meta}>NIS {s.nis}</span>}
                    {!s.statusAktif && <span className={`lencana lencana--netral ${gaya.badge}`}>Nonaktif</span>}
                  </span>
                  <Ikon nama="chevron-kanan" ukuran={18} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
