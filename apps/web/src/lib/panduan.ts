import { menuTampilBeranda } from "@/lib/beranda";
import type { Peran } from "@/lib/peran";
export interface LangkahPanduan {
  judul: string;
  isi: string;
  target?: string;
}
export function langkahPanduan(peran: Peran): LangkahPanduan[] {
  return [
    {
      judul: "Selamat datang di ruang Anda",
      isi: "Mari kenali tombol yang akan Anda gunakan. Panduan otomatis ini muncul sekali untuk akun Anda. Buka lagi melalui Akun → Panduan penggunaan.",
    },
    ...menuTampilBeranda(peran).map((m) => ({
      judul: m.label,
      isi:
        m.href === "/santri" && peran === "wali"
          ? "Lihat anak yang ditautkan ke akun Anda. Pilih nama anak untuk membuka perkembangan dan catatannya."
          : m.keterangan,
      target: `menu:${m.href}`,
    })),
    {
      judul: "Layanan lainnya",
      isi: peran === "admin"
        ? "Kumpulan layanan tambahan: perizinan, keuangan/SPP, informasi, pengaturan, dan pengelolaan banner."
        : "Kumpulan layanan tambahan dan pengaturan sesuai hak akses Anda.",
      target: "lainnya",
    },
    {
      judul: "Kabar dari pondok",
      isi: "Pilih Baca selengkapnya untuk membaca informasi. Lihat gambar utuh membuka poster tanpa pemotongan. Konfirmasikan pembacaan pada halaman detail jika diminta." +
        (peran === "admin" ? " Buka Kelola untuk membuat, menyunting, dan mengarsipkan informasi." : ""),
      target: "informasi",
    },
    {
      judul: "Notifikasi untuk Anda",
      isi: "Lonceng menampilkan pembaruan yang ditujukan kepada akun Anda. Pilih notifikasi untuk membaca rincian dan tandai yang sudah dibaca.",
      target: "notifikasi",
    },
    {
      judul: "Berpindah halaman",
      isi: "Gunakan navigasi bawah pada HP atau di samping pada komputer. Buka Akun untuk foto profil, tampilan, kata sandi, panduan, dan keluar dari aplikasi.",
      target: "navigasi",
    },
  ];
}
