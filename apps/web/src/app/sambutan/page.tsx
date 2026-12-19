"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KUNCI_SAMBUTAN_SELESAI } from "@/lib/sesi";

const SLIDE = [
  {
    judul: "Ahlan wa sahlan.",
    teks: "Selamat datang di Monitoring Santri Minhajus Sunnah Magelang. Dampingi proses belajar, hafalan, dan keseharian santri dalam satu tempat.",
    label: "Selamat datang",
    gambar: "/images/sambutan/pondok.webp",
  },
  {
    judul: "Hafalan tercatat, progres terlihat.",
    teks: "Catat setoran Buku Hafalan dan tes per juz. Lihat perkembangan hafalan melalui modul Hifzh atau detail santri sesuai akses Anda.",
    label: "Hafalan",
    gambar: "/images/sambutan/perpustakaan.webp",
  },
  {
    judul: "Belajar dan hadir dengan tertib.",
    teks: "Nilai diniyyah dan kehadiran setiap sesi tercatat rapi, sehingga perkembangan belajar lebih mudah ditinjau.",
    label: "Nilai & kehadiran",
    gambar: "/images/sambutan/kelas.webp",
  },
  {
    judul: "Keseharian juga mendapat perhatian.",
    teks: "Catatan adab, ibadah, dan kegiatan olahraga melengkapi gambaran perkembangan santri.",
    label: "Keseharian",
    gambar: "/images/sambutan/masjid.webp",
  },
  {
    judul: "Terhubung sesuai peran Anda.",
    teks: "Pengajar dan musyrif memakai akun dari admin. Wali dapat mendaftar; data anak tampil setelah akun ditautkan oleh admin.",
    label: "Akses akun",
    gambar: "/images/sambutan/administrasi.webp",
  },
];

export default function HalamanSambutan() {
  const router = useRouter();
  const [indeks, setIndeks] = useState(0);
  const slide = SLIDE[indeks];
  const terakhir = indeks === SLIDE.length - 1;
  function selesai() {
    try {
      localStorage.setItem(KUNCI_SAMBUTAN_SELESAI, "1");
    } catch {
      /* Tanpa storage, ikuti perilaku login yang sudah ada. */
    }
    router.replace("/login");
  }
  return (
    <div className="akses-shell akses-sambutan">
      <main className="perkenalan-grid">
        <div className="perkenalan-panggung">
          <img
            key={slide.gambar}
            className="perkenalan-foto"
            src={slide.gambar}
            alt=""
            width={900}
            height={900}
            loading="eager"
            decoding="async"
            fetchPriority={indeks === 0 ? "high" : "auto"}
          />
          <header className="akses-header akses-header-lewati">
            <button className="akses-lewati" type="button" onClick={selesai}>
              Lewati
            </button>
          </header>
        </div>
        <section className="perkenalan-kartu" aria-label="Perkenalan aplikasi">
          <div className="perkenalan-progres">
            <span>{slide.label}</span>
            <span>{indeks + 1} dari {SLIDE.length}</span>
          </div>
          <div className="perkenalan-isi" aria-live="polite" aria-atomic="true">
            {indeks === 0 && (
              <p className="perkenalan-salam">
                Assalamu’alaikum warahmatullahi wabarakatuh
              </p>
            )}
            <h1>{slide.judul}</h1>
            <p>{slide.teks}</p>
          </div>
          <div
            className="perkenalan-titik"
            role="group"
            aria-label="Pilih bagian perkenalan"
          >
            {SLIDE.map((s, i) => (
              <button
                key={s.label}
                type="button"
                aria-label={`Bagian ${i + 1}: ${s.label}`}
                aria-current={i === indeks ? "step" : undefined}
                onClick={() => setIndeks(i)}
              >
                <span />
              </button>
            ))}
          </div>
          <div className="perkenalan-aksi">
            {indeks > 0 && (
              <button
                type="button"
                className="akses-sekunder"
                onClick={() => setIndeks((i) => Math.max(0, i - 1))}
              >
                Kembali
              </button>
            )}
            <button
              className="tombol akses-primer"
              type="button"
              onClick={
                terakhir
                  ? selesai
                  : () => setIndeks((i) => Math.min(i + 1, SLIDE.length - 1))
              }
            >
              {terakhir ? "Masuk ke aplikasi" : "Lanjut"}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
