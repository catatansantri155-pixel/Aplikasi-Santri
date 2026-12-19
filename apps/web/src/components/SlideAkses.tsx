"use client";

import { useEffect, useRef, useState } from "react";

const GAMBAR = [
  "/images/sambutan/pondok.webp",
  "/images/sambutan/perpustakaan.webp",
  "/images/sambutan/kelas.webp",
  "/images/sambutan/masjid.webp",
  "/images/sambutan/administrasi.webp",
  "/images/sambutan/serambi.webp",
] as const;

const DURASI = 5000;

/** Dekorasi otomatis, tanpa kontrol tambahan. Berhenti saat formulir
 *  sedang digunakan, aplikasi tidak terlihat, atau gerak dikurangi. */
export default function SlideAkses() {
  const panggung = useRef<HTMLDivElement>(null);
  const [aktif, setAktif] = useState(0);
  const [sebelum, setSebelum] = useState(0);
  useEffect(() => {
    const gerak = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (
        document.hidden ||
        gerak.matches ||
        document.activeElement?.closest(".akses-kaca .akses-form-panel")
      ) return;
      const berikut = (aktif + 1) % GAMBAR.length;
      // Jangan mengosongkan panggung jika koneksi lambat dan gambar belum siap.
      const gambar = panggung.current?.querySelector<HTMLImageElement>(
        `.akses-slide-foto[data-nomor="${berikut}"] img`,
      );
      if (!gambar?.complete || !gambar.naturalWidth) return;
      setSebelum(aktif);
      setAktif(berikut);
    }, DURASI);
    return () => window.clearInterval(timer);
  }, [aktif]);

  return (
    <div ref={panggung} className="akses-slide" data-awal={aktif === sebelum ? "ya" : "tidak"} aria-hidden="true">
      {GAMBAR.map((gambar, i) => (
        <div
          className="akses-slide-foto"
          key={gambar}
          data-nomor={i}
          data-tayang={i === aktif ? "aktif" : i === sebelum ? "sebelum" : "tidak"}
          style={{ backgroundImage: `url("${gambar}")` }}
        >
          <img
            src={gambar}
            alt=""
            width={900}
            height={900}
            loading="eager"
            decoding="async"
            fetchPriority={i === 0 ? "high" : "low"}
          />
        </div>
      ))}
    </div>
  );
}
