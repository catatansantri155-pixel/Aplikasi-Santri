import type { BarisKehadiran, JadwalSesi, SesiKehadiran } from "@/lib/data/kehadiran";

export function tanggalKehadiranValid(tanggal: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return false;
  const d = new Date(tanggal + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === tanggal;
}

/** Slot kelas yang tidak diketahui relasinya bukan slot umum. */
export function slotUntukKelas(jadwal: JadwalSesi[], tingkat: number, sesi: SesiKehadiran) {
  return jadwal.filter(j => j.aktif && j.jenis === sesi &&
    (j.kelasId === null || j.kelasTingkat === tingkat));
}

export function pilihSlotKelas(jadwal: JadwalSesi[], id: string | null) {
  return jadwal.find(j => j.id === id) ?? jadwal[0] ?? null;
}

export function barisKonteksKehadiran(
  baris: BarisKehadiran[], tanggal: string, sesi: SesiKehadiran,
  jadwal: string | null, santri: ReadonlySet<string>,
): BarisKehadiran[] {
  return baris.filter(b => b.tanggal === tanggal && b.sesiJenis === sesi &&
    b.jadwalId === jadwal && santri.has(b.santriId));
}

/** Permintaan lama tidak berhak menerapkan hasil setelah konteks berpindah. */
export function buatPenjagaPermintaan() {
  let nomor = 0;
  return {
    mulai() {
      const saatIni = ++nomor;
      return () => saatIni === nomor;
    },
    batalkan() { nomor++; },
  };
}
