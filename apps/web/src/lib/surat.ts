/**
 * Daftar 114 surat Al-Qur'an, penamaan baku Indonesia (Kemenag),
 * urutan mushaf. Dipakai pemilih surat (PilihCari) pada form setoran
 * dan form ubah setoran — keputusan rapat 22 Des 2026: kolom Surat
 * tidak lagi ketik bebas. Nilai yang DISIMPAN adalah nama baku ini
 * (tanpa nomor); nomor hanya tampil pada label pilihan dan ikut
 * kata kunci pencarian.
 */
export const DAFTAR_SURAT: string[] = [
  "Al-Fatihah", "Al-Baqarah", "Ali Imran", "An-Nisa", "Al-Ma'idah",
  "Al-An'am", "Al-A'raf", "Al-Anfal", "At-Taubah", "Yunus",
  "Hud", "Yusuf", "Ar-Ra'd", "Ibrahim", "Al-Hijr",
  "An-Nahl", "Al-Isra", "Al-Kahf", "Maryam", "Thaha",
  "Al-Anbiya", "Al-Hajj", "Al-Mu'minun", "An-Nur", "Al-Furqan",
  "Asy-Syu'ara", "An-Naml", "Al-Qashash", "Al-'Ankabut", "Ar-Rum",
  "Luqman", "As-Sajdah", "Al-Ahzab", "Saba", "Fathir",
  "Yasin", "Ash-Shaffat", "Shad", "Az-Zumar", "Ghafir",
  "Fushshilat", "Asy-Syura", "Az-Zukhruf", "Ad-Dukhan", "Al-Jatsiyah",
  "Al-Ahqaf", "Muhammad", "Al-Fath", "Al-Hujurat", "Qaf",
  "Adz-Dzariyat", "Ath-Thur", "An-Najm", "Al-Qamar", "Ar-Rahman",
  "Al-Waqi'ah", "Al-Hadid", "Al-Mujadilah", "Al-Hasyr", "Al-Mumtahanah",
  "Ash-Shaff", "Al-Jumu'ah", "Al-Munafiqun", "At-Taghabun", "Ath-Thalaq",
  "At-Tahrim", "Al-Mulk", "Al-Qalam", "Al-Haqqah", "Al-Ma'arij",
  "Nuh", "Al-Jinn", "Al-Muzzammil", "Al-Muddatstsir", "Al-Qiyamah",
  "Al-Insan", "Al-Mursalat", "An-Naba", "An-Nazi'at", "'Abasa",
  "At-Takwir", "Al-Infithar", "Al-Muthaffifin", "Al-Insyiqaq", "Al-Buruj",
  "Ath-Thariq", "Al-A'la", "Al-Ghasyiyah", "Al-Fajr", "Al-Balad",
  "Asy-Syams", "Al-Lail", "Adh-Dhuha", "Asy-Syarh", "At-Tin",
  "Al-'Alaq", "Al-Qadr", "Al-Bayyinah", "Az-Zalzalah", "Al-'Adiyat",
  "Al-Qari'ah", "At-Takatsur", "Al-'Ashr", "Al-Humazah", "Al-Fil",
  "Quraisy", "Al-Ma'un", "Al-Kautsar", "Al-Kafirun", "An-Nashr",
  "Al-Lahab", "Al-Ikhlas", "Al-Falaq", "An-Nas",
];

/**
 * Opsi PilihCari surat: nilai = nama baku tersimpan, label bernomor
 * ("18. Al-Kahf"). Bila nilai saat ini (data lama ketik bebas) tidak
 * ada di daftar baku, nilai itu disertakan sebagai opsi pertama agar
 * entri lama tetap tampil dan tidak terpaksa berubah saat diubah.
 */
export function opsiSurat(
  saatIni?: string | null,
): { nilai: string; label: string; cari: string }[] {
  const opsi = DAFTAR_SURAT.map((nama, i) => ({
    nilai: nama,
    label: `${i + 1}. ${nama}`,
    cari: `${i + 1} ${nama}`,
  }));
  const lama = (saatIni ?? "").trim();
  if (lama && !DAFTAR_SURAT.includes(lama)) {
    opsi.unshift({ nilai: lama, label: lama, cari: lama });
  }
  return opsi;
}

/** Jumlah ayat per surat dalam urutan mushaf (https://quran.com/id/surahs). */
export const JUMLAH_AYAT_SURAT: readonly number[] = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77,
  227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
  60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40,
  31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

export interface RentangSurat {
  surat: string;
  suratSampai?: string | null;
  ayatDari: number;
  ayatSampai: number;
}

/** NULL berarti satu surat, termasuk semua catatan lama. */
export function normalisasiSuratSampai(surat: string, sampai?: string | null): string | null {
  const akhir = sampai?.trim();
  return akhir && akhir !== surat.trim() ? akhir : null;
}

/** Rentang lintas surat mengikuti urutan mushaf, bukan urutan angka ayat antar surat. */
export function validasiRentangSurat(r: RentangSurat): string | null {
  if (!r.surat.trim()) return "Pilih surat awal.";
  if (!Number.isSafeInteger(r.ayatDari) || !Number.isSafeInteger(r.ayatSampai) ||
      r.ayatDari < 1 || r.ayatSampai < 1) return "Ayat awal dan akhir harus bilangan bulat mulai dari 1.";
  const akhir = normalisasiSuratSampai(r.surat, r.suratSampai);
  if (!akhir) {
    // Pertahankan validasi satu surat sebelumnya agar catatan lama tetap bisa dikoreksi.
    return r.ayatSampai < r.ayatDari ? "Dalam satu surat, ayat sampai tidak boleh lebih kecil dari ayat awal." : null;
  }
  const i = DAFTAR_SURAT.indexOf(r.surat.trim());
  const j = DAFTAR_SURAT.indexOf(akhir);
  if (i < 0 || j < 0) return "Untuk lintas surat, pilih kedua surat dari daftar 114 surat.";
  if (j <= i) return "Surat akhir harus berada setelah surat awal dalam urutan mushaf.";
  if (r.ayatDari > JUMLAH_AYAT_SURAT[i]) return `Ayat awal maksimal ${JUMLAH_AYAT_SURAT[i]} untuk ${r.surat}.`;
  if (r.ayatSampai > JUMLAH_AYAT_SURAT[j]) return `Ayat akhir maksimal ${JUMLAH_AYAT_SURAT[j]} untuk ${akhir}.`;
  return null;
}

export function formatRentangSurat(r: RentangSurat): string {
  const akhir = normalisasiSuratSampai(r.surat, r.suratSampai);
  return akhir
    ? `${r.surat} ayat ${r.ayatDari} – ${akhir} ayat ${r.ayatSampai}`
    : `${r.surat} ayat ${r.ayatDari}–${r.ayatSampai}`;
}

/** Opsi kosong yang dapat dipilih kembali setelah memilih surat berbeda. */
export function opsiSuratSampai(saatIni?: string | null) {
  return [{ nilai: "", label: "Sama dengan awal", cari: "satu surat sama" }, ...opsiSurat(saatIni)];
}
