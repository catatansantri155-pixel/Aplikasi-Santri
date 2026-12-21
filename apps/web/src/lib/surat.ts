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
