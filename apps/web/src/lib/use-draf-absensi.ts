import { useEffect, useRef, useState } from "react";
import { tulis, type Draf } from "./draf-absensi";

// Dipanggil setelah data resmi selesai dimuat. Jangan pernah menulis
// saat ganti konteks, sebelum penggabungan draf dengan data resmi.
export function useDrafAbsensi(akun: string, isi: Omit<Draf, "waktu" | "y"> | null) {
  const posisi = useRef<number | null>(null);
  const [gagal, setGagal] = useState(false);
  const [pulih, setPulih] = useState(false);
  const data = isi && JSON.stringify(isi);
  useEffect(() => {
    if (!akun || !data) return;
    const d: Draf = JSON.parse(data);
    if (posisi.current !== null) {
      window.scrollTo({top: posisi.current, behavior: "instant"});
      posisi.current = null;
      setPulih(true);
    }
    const simpan = () => {
      d.y = window.scrollY;
      d.waktu = Date.now();
      setGagal(!tulis(akun, d));
    };
    simpan();
    let timer = 0;
    const gulir = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(simpan, 120);
    };
    const sembunyi = () => { if (document.hidden) simpan(); };
    window.addEventListener("scroll", gulir, { passive: true });
    window.addEventListener("pagehide", simpan);
    document.addEventListener("visibilitychange", sembunyi);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", gulir);
      window.removeEventListener("pagehide", simpan);
      document.removeEventListener("visibilitychange", sembunyi);
    };
  }, [akun, data]);
  return { posisi, pesan: !data ? "" : gagal ? "Draf gagal disimpan di perangkat. Jangan tutup halaman."
    : pulih ? "Draf dipulihkan · Perubahan tersimpan di perangkat."
    : "Draf tersimpan otomatis di perangkat." };
}
