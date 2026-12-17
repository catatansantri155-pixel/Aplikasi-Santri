# Unduh laporan terpadu — 17 Desember 2026

## Penggunaan

- Tombol PDF dan CSV di halaman data; PDF langsung dibuat di perangkat, tanpa dialog cetak atau layanan eksternal. CSV UTF-8 dengan BOM, kolom berlabel, cakupan, waktu WIB, sumber, dan bagian laporan.
- Laporan → Unduh data: pilih jenis laporan, per santri / per kelas / seluruh santri aktif yang diizinkan, serta periode atau semester. Wali hanya melihat anak tertaut. Pengajar mengikuti sesi dan modul yang diizinkan.
- Detail santri mengambil ulang seluruh riwayat kehadiran, setoran, nilai dan catatan sesuai peran; tes hifzh semester aktif. Laporan keuangan, perizinan, kesehatan dan informasi mengambil seluruh hasil halaman sesuai filter aktif. Ekspor ringkas Hifzh dan catatan mengikuti jumlah hasil yang dimuat; gunakan pusat unduh untuk riwayat lengkap.
- Kalender, informasi, olahraga, rekap tabel/grafik, daftar santri dan semester admin juga memiliki ekspor. Data akun/kredensial, lampiran pribadi dan halaman autentikasi tidak diekspor.
- Desain mobile-first (target sentuh 44 px); tidak mengubah Beranda dan autentikasi.
- PDF A4, orientasi sesuai jumlah kolom, tabel/uraian, header, footer dan halaman lanjutan. PDF berupa halaman gambar resolusi tinggi agar teks Unicode tampil konsisten; tulisan dalam PDF tidak selectable. CSV tetap berbentuk teks yang dapat diolah. Batas PDF 180 halaman; pusat laporan serta ekspor daftar paginated maksimal 5.000 baris. Bila melebihi batas, persempit cakupan/periode. Ekspor gagal secara eksplisit jika pagination tidak lengkap.

## Verifikasi

- `npm run lint`, `npm run typecheck`, `npm run test:qc` dan build Next.js.
- Uji browser pada data fiktif melalui mock Supabase, bukan database produksi. Cek file PDF dengan pdfinfo dan CSV UTF-8 BOM. Uji lima peran, cakupan per santri/kelas/pondok, hak akses berbasis fixture, mobile termasuk 320 px mode gelap/teks besar, dan desktop.
- Tidak ada perubahan skema, kebijakan RLS, atau data produksi. Pengujian mock tidak menggantikan verifikasi RLS pada staging terisolasi.
