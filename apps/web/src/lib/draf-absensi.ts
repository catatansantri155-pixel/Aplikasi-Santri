import type { SesiKehadiran, StatusKehadiran } from "./data/kehadiran";
import type { FilterPeriode } from "./filter-periode";

type Isi = Record<string, StatusKehadiran>;
export type Halaman = "kehadiran" | "olahraga";
export type Draf = {
  halaman: Halaman;
  kunci: string;
  pilihan: Isi;
  asal: Isi;
  y: number;
  waktu: number;
  kelas: string;
  periode?: FilterPeriode;
  batas?: number;
  akademik?: {
    tanggal: string;
    sesi: SesiKehadiran;
    tingkat: number;
    jadwalId: string | null;
    mapel: string;
    topik?: string;
    ringkasanMateri?: string;
  };
};

const awalan = (akun: string, halaman: Halaman) =>
  "santri.absensi.v1." + encodeURIComponent(akun) + "." + halaman + ".";

// Simpan perubahan saja. Status resmi yang berubah sejak pengisian
// selalu menang, termasuk koreksi pada sesi olahraga.
export function perubahan(pilihan: Isi, asal: Isi): Isi {
  return Object.fromEntries(Object.entries(pilihan).filter(([id, st]) => asal[id] !== st));
}

export function pulihkan(d: Draf, resmi: Isi, anggota: Set<string>): Isi {
  return Object.fromEntries(Object.entries(d.pilihan).filter(([id, st]) =>
    anggota.has(id) && ["hadir","sakit","izin","alpa","telat"].includes(st) &&
    (d.halaman === "olahraga" ? resmi[id] === d.asal[id] : resmi[id] === undefined)
  ));
}

export function baca(akun: string, halaman: Halaman, kunci?: string): Draf | null {
  try {
    const prefix = awalan(akun, halaman);
    const id = kunci ?? localStorage.getItem(prefix + "aktif");
    if (!id) return null;
    const key = prefix + "isi." + id;
    const d: Draf | null = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!d || d.halaman !== halaman || d.kunci !== id || !d.pilihan || !d.asal ||
        !Number.isFinite(d.y) || !Number.isFinite(d.waktu)) return null;
    if (Date.now() - d.waktu > 24 * 3600_000) {
      localStorage.removeItem(key);
      return null;
    }
    return d;
  } catch { return null; }
}

export function tulis(akun: string, d: Draf) {
  const prefix = awalan(akun, d.halaman);
  try {
    localStorage.setItem(prefix + "isi." + d.kunci, JSON.stringify(d));
    localStorage.setItem(prefix + "aktif", d.kunci);
    return true;
  } catch { return false; }
}

export function hapus(akun: string, halaman: Halaman, kunci: string) {
  const prefix = awalan(akun, halaman);
  try {
    localStorage.removeItem(prefix + "isi." + kunci);
    if (localStorage.getItem(prefix + "aktif") === kunci) localStorage.removeItem(prefix + "aktif");
  } catch { /* Penyimpanan perangkat diblokir. */ }
}

export function tujuan(akun: string) {
  const a = baca(akun, "kehadiran");
  const b = baca(akun, "olahraga");
  if (b && (!a || b.waktu > a.waktu)) return "/olahraga";
  return a ? "/kehadiran" : null;
}
