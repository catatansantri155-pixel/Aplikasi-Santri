"use client";

import Link from "next/link";
import KartuGalat from "@/components/KartuGalat";

/** Next.js route boundary: keep the shell usable without exposing exception details. */
export default function GalatHalaman({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert">
      <KartuGalat pesan="Terjadi kendala saat membuka halaman. Coba lagi. Bila masalah berulang, muat ulang aplikasi." onCobaLagi={reset} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        <Link href="/" className="tombol tombol-sekunder">Kembali ke beranda</Link>
        <button type="button" className="tombol tombol-sekunder" onClick={() => window.location.reload()}>Muat ulang aplikasi</button>
      </div>
    </div>
  );
}
