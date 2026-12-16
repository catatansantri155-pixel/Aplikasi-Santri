/**
 * Gaya sebaris (inline) khusus halaman Hifzh.
 *
 * Token warna, lencana bersama, dan kelas komponen kini hidup di
 * globals.css (sistem desain). Berkas ini tinggal menampung gaya
 * tata letak spesifik modul (kisi formulir 8 kolom, tabel ujian)
 * yang merujuk token yang sama — radius masukan 14px, target sentuh
 * 48px, dan palet hasil M (emas) → G (merah) selaras panduan.
 */
import type { CSSProperties } from "react";
import type { HasilUjian, NilaiSetoran } from "@/lib/hifzh";

export const gayaLabel: CSSProperties = {
  display: "grid",
  gap: 6,
  fontSize: "var(--ui-size-control)",
  fontWeight: 500,
  lineHeight: 1.5,
  minWidth: 0,
};

export const gayaMasukan: CSSProperties = {
  minHeight: 44,
  padding: "9px 11px",
  fontSize: "var(--ui-size-input)",
  fontWeight: 400,
  lineHeight: 1.5,
  fontFamily: "inherit",
  minWidth: 0,
  border: "1px solid var(--masukan)",
  borderRadius: "var(--ui-radius-control)",
  background: "var(--permukaan)",
  color: "var(--teks)",
  width: "100%",
};

export const gayaMasukanTerkunci: CSSProperties = {
  ...gayaMasukan,
  border: "1px dashed var(--masukan)",
  background: "var(--hijau-muda)",
  color: "var(--hijau-gelap)",
  fontWeight: 500,
};

export const gayaKisiDua: CSSProperties = {
  display: "grid",
  gap: 12,
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
};

export const gayaKisiTiga: CSSProperties = {
  display: "grid",
  gap: 12,
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
};

export const gayaFormulirLebar: CSSProperties = {
  display: "grid",
  gap: 12,
  maxWidth: 560,
};

export const gayaPetunjuk: CSSProperties = {
  margin: 0,
  fontSize: "calc(12px * var(--skala-teks, 1))",
  color: "var(--teks-redup)",
  fontWeight: 400,
};

/** Lencana nilai setoran: L hijau (lancar), U merah bata (ulang).
 *  Gaya Lovable (port 4 Nov 2026): tanpa garis tepi, sudut 10px,
 *  tint lembut + teks nada status. */
export function gayaLencanaNilai(nilai: NilaiSetoran): CSSProperties {
  return {
    display: "inline-block",
    minWidth: 34,
    textAlign: "center",
    padding: "2px 8px",
    borderRadius: 5,
    fontWeight: 600,
    fontSize: "calc(12px * var(--skala-teks, 1))",
    background: nilai === "L" ? "color-mix(in srgb, var(--status-hadir) 14%, var(--permukaan))" : "color-mix(in srgb, var(--status-alpa) 14%, var(--permukaan))",
    color: nilai === "L" ? "var(--status-hadir)" : "var(--status-alpa)",
  };
}

/** Lencana hasil ujian per juz, bertingkat dari M (terbaik) ke G.
 *  Gaya Lovable: M kini tint emas datar (bukan gradien emas penuh);
 *  tingkat lain memakai tint nada yang sama dengan lencana bersama. */
export function gayaLencanaHasil(hasil: HasilUjian): CSSProperties {
  const peta: Record<HasilUjian, { latar: string; teks: string }> = {
    M: { latar: "var(--emas-muda)", teks: "var(--emas-gelap)" },
    BS: { latar: "color-mix(in srgb, var(--status-hadir) 14%, var(--permukaan))", teks: "var(--status-hadir)" },
    B: { latar: "color-mix(in srgb, var(--ui-accent) 14%, var(--permukaan))", teks: "var(--ui-accent)" },
    C: { latar: "color-mix(in srgb, var(--status-sakit) 14%, var(--permukaan))", teks: "var(--status-sakit)" },
    K: { latar: "color-mix(in srgb, var(--status-sakit) 14%, var(--permukaan))", teks: "var(--status-sakit)" },
    G: { latar: "color-mix(in srgb, var(--status-alpa) 14%, var(--permukaan))", teks: "var(--status-alpa)" },
  };
  const warna = peta[hasil];
  return {
    display: "inline-block",
    minWidth: 40,
    textAlign: "center",
    padding: "2px 8px",
    borderRadius: 5,
    fontWeight: 600,
    fontSize: "calc(12px * var(--skala-teks, 1))",
    background: warna.latar,
    color: warna.teks,
  };
}

/* Tabel MUAT lebar layar (tanpa minWidth & tanpa gulir horizontal —
   syarat keras arah UI UNPIX); sel dirampingkan dan kepala kolom
   boleh membungkus agar 7 kolom juz muat di layar sempit. */
export const gayaTabel: CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: "calc(13px * var(--skala-teks, 1))",
};

export const gayaSelKepala: CSSProperties = {
  textAlign: "left",
  padding: "8px 6px",
  background: "var(--redup)",
  borderBottom: "1px solid var(--garis)",
  color: "var(--teks-redup)",
  fontSize: "calc(12px * var(--skala-teks, 1))",
  fontWeight: 600,
};

export const gayaSel: CSSProperties = {
  padding: "8px 6px",
  borderBottom: "1px solid var(--garis)",
  verticalAlign: "top",
};
