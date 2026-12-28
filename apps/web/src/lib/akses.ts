/**
 * PETA AKSES MODUL PER PERAN — satu-satunya sumber kebenaran gerbang
 * fitur di LEVEL TAMPILAN (mode Supabase).
 *
 * Dipakai bersama oleh:
 * - navigasi kerangka (src/components/NavTautan.tsx),
 * - kartu modul di beranda (src/app/page.tsx),
 * - penjaga per halaman (src/components/PenjagaModul.tsx).
 * Jangan menuliskan daftar peran modul di tempat lain; ubah di sini.
 *
 * Catatan cakupan:
 * - Ini gerbang TAMPILAN: menyembunyikan menu/kartu/form dari peran
 *   yang tidak berhak dan menolak render isi modul lewat URL langsung.
 *   Penegakan keamanan yang sesungguhnya tetap RLS Supabase (wali hanya
 *   menerima baris anaknya sendiri, dsb.).
 * - MODE CONTOH (env Supabase kosong) TIDAK memakai peta ini sama
 *   sekali: semua menu & modul tampil seperti perilaku semula.
 * - Bentuk-bentuk form di dalam modul mengikuti modulnya: form
 *   kehadiran cepat ada di halaman Kehadiran, form setoran & ujian
 *   hifzh di halaman Hifzh, form catatan di halaman Catatan — semuanya
 *   terjaga oleh gerbang modul halamannya. Halaman detail santri hanya
 *   berisi tampilan baca (tanpa form), jadi wali yang membuka anaknya
 *   memang hanya-lihat murni. Satu-satunya pengecualian di dalam
 *   halaman: REVISI kehadiran tetap khusus admin (lihat
 *   bolehRevisiKehadiran di bawah), sesuai aturan yang sudah ada.
 * - Di dalam halaman modul, formulir INPUT AWAL mengikuti peta kedua
 *   (bolehInput di bawah): sejak keputusan user 4 Nov 2026 admin
 *   hanya memantau & mengoreksi, bukan mengisi dari nol.
 */
import { PERAN, SEMUA_PERAN, type Peran } from "@/lib/peran";

/** Kunci modul yang dipakai navigasi, kartu beranda, dan penjaga. */
export type KunciModul =
  | "kalender"
  | "kesehatan"
  | "keuangan"
  | "perizinan"
  | "beranda"
  | "santri"
  | "kehadiran"
  | "hifzh"
  | "diniyyah"
  | "ekstrakurikuler"
  | "catatan"
  | "rekap"
  | "olahraga"
  | "admin"
  | "menu"
  | "akun"
  | "grafik"
  | "laporan";

/**
 * Peran yang BOLEH membuka tiap modul (mode Supabase).
 * - beranda & santri: semua peran (wali memang hanya menerima anaknya
 *   sendiri dari RLS, jadi daftar santri aman dibuka semua peran).
 * - kehadiran: admin + ketiga pengajar (musyrif & wali tidak).
 * - hifzh: admin + pengajar hifzh.
 * - diniyyah: admin + pengajar diniyyah.
 * - ekstrakurikuler: admin + pengajar ekstrakurikuler.
 * - catatan: admin + pengajar hifzh/diniyyah + musyrif (wali &
 *   pengajar ekstrakurikuler tidak; selaras policy restrictive
 *   catatan_kelas_* 20261221170000 yang hanya mengakui tautan
 *   hifzh/diniyyah/musyrif — audit area D 27 Des 2026).
 * - rekap: admin + ketiga pengajar + musyrif (wali tidak; ringkasan
 *   anaknya tersedia di beranda & detail santri). Kunci ini kini
 *   ALIAS warisan: sejak Fase 2 audit (3 Nov 2026) Rekap & Grafik
 *   dilebur menjadi modul "laporan"; halaman /rekap & /grafik hanya
 *   mengalihkan ke /laporan.
 * - olahraga: admin + pengajar hifzh/diniyyah + musyrif (wali &
 *   pengajar ekstrakurikuler tidak membuka modulnya — kehadiran
 *   olahraga anak wali tetap terbaca lewat RLS di database, dan
 *   policy restrictive olahraga_hadir_kelas_* memang hanya mengakui
 *   tautan hifzh/diniyyah/musyrif — audit area D 27 Des 2026).
 * - admin: HANYA admin (panel kelola data induk: santri, semester,
 *   tautan wali). Semua peran lain ditolak, termasuk lewat URL
 *   langsung; di database, tulis santri/semester/wali_santri memang
 *   hanya lolos untuk admin (kebijakan *_tulis_admin di 0003_rls.sql).
 */
export const PETA_AKSES_MODUL: Record<KunciModul, Peran[]> = {
  // Pengajuan oleh wali; keputusan dan keluar/kembali oleh admin/musyrif. RLS tetap wajib.
  kalender: [...SEMUA_PERAN],
  kesehatan: [PERAN.ADMIN, PERAN.MUSYRIF, PERAN.WALI],
  keuangan: [PERAN.ADMIN, PERAN.WALI],
  perizinan: [PERAN.ADMIN, PERAN.MUSYRIF, PERAN.WALI],
  beranda: [...SEMUA_PERAN],
  santri: [...SEMUA_PERAN],
  kehadiran: [
    PERAN.ADMIN,
    PERAN.PENGAJAR_HIFZH,
    PERAN.PENGAJAR_DINIYYAH,
    PERAN.PENGAJAR_EKSTRAKURIKULER,
  ],
  hifzh: [PERAN.ADMIN, PERAN.PENGAJAR_HIFZH],
  diniyyah: [PERAN.ADMIN, PERAN.PENGAJAR_DINIYYAH],
  ekstrakurikuler: [PERAN.ADMIN, PERAN.PENGAJAR_EKSTRAKURIKULER],
  catatan: [
    PERAN.ADMIN,
    PERAN.PENGAJAR_HIFZH,
    PERAN.PENGAJAR_DINIYYAH,
    PERAN.MUSYRIF,
  ],
  rekap: [
    PERAN.ADMIN,
    PERAN.PENGAJAR_HIFZH,
    PERAN.PENGAJAR_DINIYYAH,
    PERAN.PENGAJAR_EKSTRAKURIKULER,
    PERAN.MUSYRIF,
  ],
  olahraga: [
    PERAN.ADMIN,
    PERAN.PENGAJAR_HIFZH,
    PERAN.PENGAJAR_DINIYYAH,
    PERAN.MUSYRIF,
  ],
  admin: [PERAN.ADMIN],
  // menu & akun: halaman kerangka untuk pengguna yang SUDAH login
  // (semua peran). Bukan modul data — isinya tersaring peran lagi
  // (menu hanya memuat modul yang boleh dibuka peran itu; akun hanya
  // menampilkan profil sendiri). Anonim tidak sampai ke sini karena
  // penjaga kerangka mengarahkannya ke /login.
  menu: [...SEMUA_PERAN],
  akun: [...SEMUA_PERAN],
  // grafik: halaman visualisasi untuk semua peran yang login
  // (revisi biru 3 Nov 2026, menggantikan slot Menu di navigasi
  // bawah). Semua angkanya berasal dari fungsi data yang sama
  // dengan modul Rekap & modul-modul sumbernya, yang menghormati
  // RLS: staf melihat agregat semua santri, wali hanya agregat
  // anaknya sendiri (atau keadaan kosong yang sopan).
  // Kini ALIAS warisan dari "laporan" (Fase 2 audit).
  grafik: [...SEMUA_PERAN],
  // laporan: peleburan Rekap + Grafik (Fase 2 audit, keputusan user
  // 3 Nov 2026 21:03 mengikuti usulan audit). Satu pintu berisi dua
  // tampilan: ringkasan visual (bekas Grafik) dan rincian tabel
  // (bekas Rekap). Dibuka SEMUA peran yang login — termasuk wali,
  // yang membukanya sebagai "Perkembangan" anaknya: semua angka
  // berasal dari fungsi data yang menghormati RLS, jadi wali hanya
  // menerima agregat anaknya sendiri (gerbang data tetap di RLS,
  // bukan di peta tampilan ini).
  laporan: [...SEMUA_PERAN],
};

/**
 * True bila peran boleh membuka modul. Peran yang belum diketahui
 * (null/undefined — profil belum termuat atau belum terdaftar) selalu
 * false, agar fitur terbatas tidak pernah tampil sebelum dipastikan.
 */
export function bolehAksesModul(
  peran: Peran | null | undefined,
  modul: KunciModul,
): boolean {
  if (!peran) return false;
  return PETA_AKSES_MODUL[modul].includes(peran);
}

/**
 * Menu gabungan peran rangkap (keputusan user 21 Des 2026): modul
 * tampil/bisa dibuka bila SALAH SATU peran yang dimiliki berhak,
 * bukan hanya peran aktif. Kasus Idris (hifzh+diniyyah+musyrif):
 * Diniyyah keluar tanpa switch dulu.
 */
export function bolehAksesModulSemuaPeran(
  semuaPeran: Peran[] | null | undefined,
  modul: KunciModul,
): boolean {
  if (!semuaPeran?.length) return false;
  return semuaPeran.some((peran) => bolehAksesModul(peran, modul));
}

/**
 * Peran pemilik modul untuk perpindahan peran aktif otomatis saat
 * modul diklik/dibuka: peran aktif dipertahankan bila sudah berhak;
 * selain itu peran pertama yang dimiliki dan berhak atas modul ini.
 * Null bila tidak ada peran yang berhak.
 */
export function peranPemilikModul(
  semuaPeran: Peran[] | null | undefined,
  peranAktif: Peran | null | undefined,
  modul: KunciModul,
): Peran | null {
  if (!semuaPeran?.length) return null;
  if (peranAktif && bolehAksesModul(peranAktif, modul)) return peranAktif;
  return semuaPeran.find((peran) => bolehAksesModul(peran, modul)) ?? null;
}

/**
 * True bila modul boleh dibuka SEMUA peran. Dipakai saat profil belum
 * termuat: hanya modul semacam ini yang aman ditampilkan (tidak ada
 * kedipan fitur terlarang untuk peran mana pun).
 */
export function modulUntukSemuaPeran(modul: KunciModul): boolean {
  return SEMUA_PERAN.every((peran) => PETA_AKSES_MODUL[modul].includes(peran));
}

/** Revisi status kehadiran: khusus admin, di semua mode tampilan. */
export function bolehRevisiKehadiran(peran: Peran | null | undefined): boolean {
  return peran === PERAN.ADMIN;
}

/* ------------------------------------------------------------------ */
/* Gerbang JENIS SESI per peran (perintah user 21 Nov 2026)            */
/*                                                                     */
/* Prinsip user: pengajar hifzh hanya memegang fitur & data hifzh,     */
/* pengajar diniyyah hanya fitur & data diniyyah — tidak ada fitur     */
/* lintas peran. Peta modul di atas memisahkan HALAMAN Hifzh dan       */
/* Diniyyah, tetapi halaman bersama (Kehadiran, Laporan, detail        */
/* santri) merender data KEDUA jenis untuk kedua pengajar. Peta di     */
/* bawah ini yang dipakai halaman bersama untuk menyaring DATA yang    */
/* dirender per jenis sesi:                                            */
/* - admin: semua jenis (tetap semua, terkelompok jelas per jenis).    */
/* - pengajar_hifzh: hanya "hifzh".                                    */
/* - pengajar_diniyyah: hanya "diniyyah".                              */
/* - pengajar_ekstrakurikuler: hanya "ekstrakurikuler".                */
/* - musyrif & wali: semua jenis — cakupan mereka TIDAK berubah        */
/*   (wali memang hanya menerima data anaknya sendiri lewat RLS;       */
/*   musyrif membaca perkembangan santri seperti semula).              */
/* - peran belum diketahui (null): tidak ada jenis yang boleh tampil,  */
/*   agar data lintas peran tidak berkedip sebelum profil termuat.     */
/* Penegakan tulis di database sudah per sesi (RLS 0005 + penguatan    */
/* 20261109); peta ini menutup sisi tampilannya.                       */
/* ------------------------------------------------------------------ */

/** Jenis sesi/konten berkepengajaran: hifzh, diniyyah, ekstrakurikuler. */
export type JenisSesi = "hifzh" | "diniyyah" | "ekstrakurikuler";

export const SEMUA_JENIS_SESI: JenisSesi[] = [
  "hifzh",
  "diniyyah",
  "ekstrakurikuler",
];

/** Daftar jenis sesi yang datanya boleh dirender untuk peran ini. */
export function daftarSesiUntukPeran(
  peran: Peran | null | undefined,
): JenisSesi[] {
  if (!peran) return [];
  if (peran === PERAN.PENGAJAR_HIFZH) return ["hifzh"];
  if (peran === PERAN.PENGAJAR_DINIYYAH) return ["diniyyah"];
  if (peran === PERAN.PENGAJAR_EKSTRAKURIKULER) return ["ekstrakurikuler"];
  return [...SEMUA_JENIS_SESI];
}

/**
 * Gabungan jenis sesi dari SEMUA peran yang dimiliki (peran rangkap),
 * urutan tetap hifzh, diniyyah, ekstrakurikuler. Meniru pola menu
 * gabungan bolehAksesModulSemuaPeran: pengajar hifzh utama + diniyyah
 * tambahan melihat sesi keduanya tanpa switch peran dulu. Peran
 * tunggal hasilnya sama persis dengan daftarSesiUntukPeran; admin,
 * musyrif, dan wali tetap semua sesi; belum diketahui = kosong.
 */
export function daftarSesiUntukSemuaPeran(
  semuaPeran: Peran[] | null | undefined,
): JenisSesi[] {
  if (!semuaPeran?.length) return [];
  // Halaman kehadiran hanya untuk admin & pengajar: peran wali/
  // musyrif tambahan TIDAK membuka semua sesi (audit fungsional
  // 27 Des 2026 — pengajar diniyyah+wali sempat melihat tab sesi
  // hifzh & ekstrakurikuler). daftarSesiUntukPeran tetap memberi
  // semua sesi untuk wali/musyrif di detail santri/grafik/rekap.
  const peranKehadiran = semuaPeran.filter(
    (peran) =>
      peran === PERAN.ADMIN ||
      peran === PERAN.PENGAJAR_HIFZH ||
      peran === PERAN.PENGAJAR_DINIYYAH ||
      peran === PERAN.PENGAJAR_EKSTRAKURIKULER,
  );
  return SEMUA_JENIS_SESI.filter((sesi) =>
    peranKehadiran.some((peran) => daftarSesiUntukPeran(peran).includes(sesi)),
  );
}

/** True bila data jenis sesi ini boleh tampil untuk peran tsb. */
export function sesiBolehDilihat(
  peran: Peran | null | undefined,
  sesi: JenisSesi,
): boolean {
  return daftarSesiUntukPeran(peran).includes(sesi);
}

/**
 * MODE PANTAUAN ADMIN (keputusan user 4 Nov 2026): Admin Utama
 * bertugas MEMANTAU dan MENGOREKSI/REVISI entri yang sudah ada —
 * BUKAN mengisi/menilai dari nol. Formulir input awal hanya tampil
 * untuk peran pemilik tugas tiap modul:
 * - kehadiran: ketiga pengajar (per sesi masing-masing; pengetatan
 *   per sesi tetap dijaga RLS 0005),
 * - hifzh: pengajar hifzh,
 * - diniyyah: pengajar diniyyah,
 * - ekstrakurikuler: pengajar ekstrakurikuler,
 * - catatan: pengajar hifzh, pengajar diniyyah, & musyrif,
 * - olahraga: pengajar hifzh, pengajar diniyyah, & musyrif.
 * Admin TIDAK termasuk di modul mana pun di peta ini. Ini gerbang
 * TAMPILAN di dalam halaman yang memang boleh dibuka admin (lewat
 * PETA_AKSES_MODUL); RLS tidak berubah. MODE CONTOH tidak memakai
 * peta ini (halaman memeriksa sumber datanya sendiri), sama seperti
 * peta akses modul.
 */
export type KunciModulInput = Extract<
  KunciModul,
  | "kehadiran"
  | "hifzh"
  | "diniyyah"
  | "ekstrakurikuler"
  | "catatan"
  | "olahraga"
>;

export const PETA_INPUT_MODUL: Record<KunciModulInput, Peran[]> = {
  kehadiran: [
    PERAN.PENGAJAR_HIFZH,
    PERAN.PENGAJAR_DINIYYAH,
    PERAN.PENGAJAR_EKSTRAKURIKULER,
  ],
  hifzh: [PERAN.PENGAJAR_HIFZH],
  diniyyah: [PERAN.PENGAJAR_DINIYYAH],
  ekstrakurikuler: [PERAN.PENGAJAR_EKSTRAKURIKULER],
  catatan: [PERAN.PENGAJAR_HIFZH, PERAN.PENGAJAR_DINIYYAH, PERAN.MUSYRIF],
  olahraga: [PERAN.PENGAJAR_HIFZH, PERAN.PENGAJAR_DINIYYAH, PERAN.MUSYRIF],
};

/** True bila peran adalah pemilik tugas yang boleh mengisi formulir awal modul. */
export function bolehInput(
  peran: Peran | null | undefined,
  modul: KunciModulInput,
): boolean {
  if (!peran) return false;
  return PETA_INPUT_MODUL[modul].includes(peran);
}

/**
 * True bila SALAH SATU peran yang dimiliki boleh mengisi formulir
 * awal modul (peran rangkap, pola sama dengan menu gabungan). Akun
 * admin yang juga pengajar mengisi dalam kapasitas pengajarnya;
 * admin murni tetap mode pantauan.
 */
export function bolehInputSemuaPeran(
  semuaPeran: Peran[] | null | undefined,
  modul: KunciModulInput,
): boolean {
  if (!semuaPeran?.length) return false;
  return semuaPeran.some((peran) => bolehInput(peran, modul));
}

/**
 * Catatan singkat yang tampil di tempat formulir yang disembunyikan
 * dari admin (mode pantauan). `pemilik` menyebut peran pengisi awal,
 * mis. "pengajar hifzh".
 */
export function pesanModePantauan(pemilik: string): string {
  return (
    `Mode pantauan admin — input awal dilakukan ${pemilik}; ` +
    "admin mengoreksi entri yang sudah ada."
  );
}

/** Pesan baku saat peran membuka modul yang tidak berhak dibukanya. */
export const PESAN_TIDAK_ADA_AKSES =
  "Anda tidak memiliki akses ke modul ini untuk peran Anda.";

/** Petakan pathname (App Router) ke kunci modulnya; null bila bukan modul. */
export function modulDariPath(pathname: string): KunciModul | null {
  if (pathname === "/perizinan" || pathname.startsWith("/perizinan/"))
    return "perizinan";
  if (pathname === "/keuangan" || pathname.startsWith("/keuangan/"))
    return "keuangan";
  if (pathname === "/kalender") return "kalender";
  if (pathname === "/kesehatan") return "kesehatan";
  if (pathname === "/banner") return "admin";
  if (pathname === "/") return "beranda";
  if (pathname === "/santri" || pathname.startsWith("/santri/")) {
    return "santri";
  }
  if (pathname === "/kehadiran") return "kehadiran";
  if (pathname === "/hifzh") return "hifzh";
  if (pathname === "/diniyyah") return "diniyyah";
  if (
    pathname === "/ekstrakurikuler" ||
    pathname.startsWith("/ekstrakurikuler/")
  )
    return "ekstrakurikuler";
  if (pathname === "/catatan") return "catatan";
  if (pathname === "/rekap") return "rekap";
  if (pathname === "/olahraga") return "olahraga";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return "admin";
  }
  if (pathname === "/menu" || pathname === "/lainnya") return "menu";
  if (
    pathname === "/informasi" ||
    pathname.startsWith("/informasi/") ||
    pathname === "/notifikasi"
  )
    return "laporan";
  if (pathname === "/akun") return "akun";
  if (pathname === "/grafik") return "grafik";
  if (pathname === "/laporan" || pathname.startsWith("/laporan/")) {
    return "laporan";
  }
  return null;
}
