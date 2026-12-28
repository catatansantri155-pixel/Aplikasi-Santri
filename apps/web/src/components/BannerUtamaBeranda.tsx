"use client";

import { useEffect, useState } from "react";
import { SLIDE_BERANDA } from "@/lib/beranda-visual";

/** Pergantian gambar dan judul serempak; tanpa kontrol atau tautan tambahan.
 * Hanya gambar berikutnya dimuat di muka dengan prioritas rendah; satu gambar
 * yang dirender. Tidak ada lapisan gambar lama di belakang teks baru. */
export default function BannerUtamaBeranda() {
  const [aktif, setAktif] = useState(0);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let berikut = (aktif + 1) % SLIDE_BERANDA.length;
    let gambar: HTMLImageElement | null = null;
    const siapkan = () => {
      if (document.hidden || media.matches || berikut === aktif) return;
      if (gambar) return;
      gambar = new Image();
      gambar.decoding = "async";
      gambar.fetchPriority = "low";
      gambar.src = SLIDE_BERANDA[berikut].gambar;
    };
    siapkan();
    const timer = window.setInterval(() => {
      if (document.hidden || media.matches) return;
      siapkan();
      if (!gambar?.complete) return;
      if (gambar.naturalWidth) {
        setAktif(berikut);
        return;
      }
      // Berkas gagal: tetap tampilkan gambar lama dan coba kandidat berikut.
      berikut = (berikut + 1) % SLIDE_BERANDA.length;
      if (berikut === aktif) berikut = (berikut + 1) % SLIDE_BERANDA.length;
      gambar = null;
      siapkan();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [aktif]);

  const slide = SLIDE_BERANDA[aktif];
  return (
    <div className="beranda-intro beranda-slide-utama" data-slide={aktif} aria-live="off">
      <div className="beranda-slide-visual" aria-hidden="true">
        <img
          key={slide.gambar}
          className="beranda-ilustrasi beranda-slide-foto"
          data-nomor={aktif}
          data-tayang="aktif"
          src={slide.gambar}
          alt=""
          decoding="async"
          loading="eager"
          fetchPriority={aktif === 0 ? "high" : "auto"}
          style={{ objectPosition: slide.posisi }}
        />
      </div>
      <div className="beranda-intro-teks beranda-slide-salinan">
        {SLIDE_BERANDA.map((item, i) => (
          <div key={item.judul} className="beranda-slide-teks" data-tayang={i === aktif ? "aktif" : "tidak"} aria-hidden={i !== aktif}>
            <h1>{item.judul}</h1>
            <p>{item.isi}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
