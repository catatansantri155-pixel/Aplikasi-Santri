import { menuTampilBeranda } from "@/lib/beranda";
import type { NamaIkon } from "@/components/Ikon";
import type { Peran } from "@/lib/peran";
export interface LangkahPanduan {
  judul: string;
  isi: string;
  target?: string;
  ikon: NamaIkon;
}
export function langkahPanduan(peran: Peran): LangkahPanduan[] {
  return [
    {
      judul: "Selamat datang di ruang Anda",
      isi: "Kenali menu sesuai peran Anda. Riwayat tersedia di modul masing-masing. Panduan dapat dibuka kembali kapan saja melalui Akun → Panduan penggunaan.",
      ikon: "bintang",
    },
    ...menuTampilBeranda(peran).map((m) => ({
      judul: m.label,
      ikon: m.ikon,
      isi:
        m.href === "/santri" && peran === "wali"
          ? "Lihat anak yang ditautkan ke akun Anda. Pilih nama anak untuk membuka perkembangan dan catatannya."
          : peran === "admin" && ["/hifzh", "/diniyyah", "/kehadiran", "/catatan", "/olahraga"].includes(m.href)
            ? "Buka modul untuk memantau data dan menindaklanjuti koreksi yang tersedia sesuai hak admin."
            : peran === "wali" && m.href === "/laporan"
              ? "Buka perkembangan untuk membaca laporan anak yang tertaut."
              : m.keterangan,
      target: `menu:${m.href}`,
    })),
    {
      judul: "Layanan lainnya",
      ikon: "menu",
      isi: peran === "admin"
        ? "Kumpulan layanan tambahan: perizinan, keuangan/SPP, informasi, pengaturan, dan pengelolaan banner."
        : "Kumpulan layanan tambahan dan pengaturan sesuai hak akses Anda.",
      target: "lainnya",
    },
    {
      judul: "Kabar dari pondok",
      ikon: "catatan",
      isi: "Pilih Baca selengkapnya untuk membaca informasi. Lihat gambar utuh membuka poster tanpa pemotongan. Konfirmasikan pembacaan pada halaman detail jika diminta." +
        (peran === "admin" ? " Buka Kelola untuk membuat, menyunting, dan mengarsipkan informasi." : ""),
      target: "informasi",
    },
    {
      judul: "Notifikasi untuk Anda",
      ikon: "lonceng",
      isi: "Lonceng menampilkan pembaruan yang ditujukan kepada akun Anda. Pilih notifikasi untuk membaca rincian dan tandai yang sudah dibaca.",
      target: "notifikasi",
    },
    {
      judul: "Berpindah halaman",
      ikon: "beranda",
      isi: "Gunakan navigasi bawah pada HP atau di samping pada komputer. Buka Akun untuk foto profil, tampilan, kata sandi, panduan, dan keluar dari aplikasi.",
      target: "navigasi",
    },
  ];
}
