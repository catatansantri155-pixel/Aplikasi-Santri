"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseTerhubung } from "@/lib/data/santri";
import { ambilBanner, PONDOK_BERUBAH } from "@/lib/data/pondok-layanan";
import { indeksMotivasiHarian, MOTIVASI_HARIAN } from "@/lib/beranda-visual";
export const BANNER_MOTIVASI = [
  ["Ruang belajar", "Buku, tanaman, dan lampu di ruang belajar pondok."],
  ["Ruang mengaji", "Al-Qur’an, rehal kayu, alas duduk, dan lentera."],
  ["Persiapan belajar", "Papan kehadiran, jam, dan alat tulis."],
  ["Catatan belajar", "Buku catatan terbuka dengan pena dan pembatas buku."],
  [
    "Perlengkapan olahraga",
    "Bola, botol minum, dan handuk di lingkungan pondok.",
  ],
  ["Lingkungan pondok", "Bangunan pondok dengan taman dan halaman yang asri."],
  ["Langkah kebaikan", "Jalan setapak menuju gerbang taman dan tanaman muda."],
];
export default function BannerMotivasi({ admin = false }: { admin?: boolean }) {
  const contoh = !supabaseTerhubung();
  const [slides, setSlides] = useState(() =>
      contoh
        ? BANNER_MOTIVASI.map(([judul, alt], i) => ({
            id: String(i),
            judul,
            alt,
            gambar_url: `/images/banner/suasana-${i + 1}.webp`,
          }))
        : [],
    ),
    [muat, setMuat] = useState(!contoh),
    [galat, setGalat] = useState("");
  const [pesanHarian, setPesanHarian] = useState<string>(MOTIVASI_HARIAN[0]);
  useEffect(() => {
    const perbarui = () => setPesanHarian(MOTIVASI_HARIAN[indeksMotivasiHarian(new Date())]);
    perbarui();
    const timer = window.setInterval(perbarui, 30_000);
    window.addEventListener("focus", perbarui);
    document.addEventListener("visibilitychange", perbarui);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", perbarui);
      document.removeEventListener("visibilitychange", perbarui);
    };
  }, []);
  const [aktif, setAktif] = useState(0),
    [hover, setHover] = useState(false),
    [fokus, setFokus] = useState(false),
    [terlihat, setTerlihat] = useState(true),
    [kurangiGerak, setKurangiGerak] = useState(true);
  useEffect(() => {
    if (contoh) return;
    let hidup = true;
    async function refresh() {
      try {
        const d = await ambilBanner();
        if (hidup) {
          setSlides(
            d.map((b) => ({
              id: b.id,
              judul: b.judul,
              alt: b.judul,
              gambar_url: b.gambar_url ?? "",
            })),
          );
          setAktif((i) => Math.min(i, Math.max(0, d.length - 1)));
          setGalat("");
        }
      } catch {
        if (hidup) setGalat("Banner belum dapat dimuat.");
      } finally {
        if (hidup) setMuat(false);
      }
    }
    void refresh();
    window.addEventListener(PONDOK_BERUBAH, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      hidup = false;
      window.removeEventListener(PONDOK_BERUBAH, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [contoh]);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const perbarui = () => setKurangiGerak(media.matches),
      visibilitas = () => setTerlihat(!document.hidden);
    perbarui();
    visibilitas();
    media.addEventListener("change", perbarui);
    document.addEventListener("visibilitychange", visibilitas);
    return () => {
      media.removeEventListener("change", perbarui);
      document.removeEventListener("visibilitychange", visibilitas);
    };
  }, []);
  useEffect(() => {
    if (hover || fokus || !terlihat || kurangiGerak || slides.length < 2)
      return;
    const id = window.setInterval(
      () => setAktif((i) => (i + 1) % slides.length),
      7000,
    );
    return () => window.clearInterval(id);
  }, [hover, fokus, terlihat, kurangiGerak, slides.length, aktif]);
  if (muat || !slides.length)
    return (
      <>
        <section className="banner-gambar banner-harian banner-harian--tanpa-gambar" aria-label="Motivasi santri">
          <div className="banner-motivasi-teks"><span aria-hidden="true">“</span><p>{pesanHarian}</p></div>
        </section>
        {!muat && admin && (
          <section className="banner-kosong">
            <p>{galat || "Belum ada banner yang ditayangkan."}</p>
            <Link href="/banner" className="tombol tombol-sekunder">Kelola banner</Link>
          </section>
        )}
      </>
    );
  const slide = slides[Math.min(aktif, slides.length - 1)];
  return (
    <section
      className="banner-gambar banner-harian"
      aria-roledescription="carousel"
      aria-label="Motivasi santri"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocusCapture={() => setFokus(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setFokus(false);
      }}
    >
      <div className="banner-gambar-bidang" data-bawaan={slide.gambar_url.startsWith("/images/banner/suasana-") ? "ya" : "tidak"} aria-live="off">
        <img
          src={slide.gambar_url}
          width={2172}
          height={724}
          alt={slide.alt}
          decoding="async"
          loading="lazy"
        />
        {slides.length > 1 && (
          <div className="banner-kontrol">
            <div
              className="banner-indikator"
              role="group"
              aria-label="Pilih banner"
            >
              {slides.map((b, i) => (
                <button
                  type="button"
                  key={b.id}
                  aria-label={`Banner ${i + 1}: ${b.judul}`}
                  aria-current={i === aktif ? "true" : undefined}
                  onClick={() => setAktif(i)}
                >
                  <span />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="banner-motivasi-teks"><span aria-hidden="true">“</span><p>{pesanHarian}</p></div>
    </section>
  );
}
