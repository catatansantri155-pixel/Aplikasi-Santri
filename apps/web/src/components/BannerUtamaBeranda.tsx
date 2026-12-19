"use client";

import { useEffect, useRef, useState } from "react";
import { SLIDE_BERANDA } from "@/lib/beranda-visual";

/** Pergantian gambar dan judul serempak; tanpa kontrol atau tautan tambahan.
 * Gambar dimuat di muka dengan prioritas rendah, lalu hanya satu gambar
 * yang dirender. Tidak ada lapisan gambar lama di belakang teks baru. */
export default function BannerUtamaBeranda() {
  const pramuat = useRef<HTMLImageElement[]>([]);
  const [aktif, setAktif] = useState(0);

  useEffect(() => {
    pramuat.current = SLIDE_BERANDA.map((slide) => {
      const gambar = new Image();
      gambar.decoding = "async";
      gambar.fetchPriority = "low";
      gambar.src = slide.gambar;
      return gambar;
    });
    return () => { pramuat.current = []; };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (document.hidden || media.matches) return;
      // Pertahankan slide aktif saat gambar berikutnya belum berhasil dimuat.
      const berikut = (aktif + 1) % SLIDE_BERANDA.length;
      const gambar = pramuat.current[berikut];
      if (!gambar?.complete || !gambar.naturalWidth) return;
      setAktif(berikut);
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
